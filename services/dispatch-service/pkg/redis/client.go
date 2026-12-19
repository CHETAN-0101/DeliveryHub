package redis

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"github.com/deliveryhub/dispatch-service/internal/model"
	"github.com/go-redis/redis/v8"
	"github.com/google/uuid"
)

// scheduledRetriesKey is the Redis key for storing scheduled retry entries.
// Each entry is a sorted set member (event ID) with a score (unix nanosecond timestamp).
const scheduledRetriesKey = "deliveryhub:scheduled_retries"

// DispatchEventEntry represents a dispatch event stored in Redis.
type DispatchEventEntry struct {
	ID        string    `json:"id"`
	Type      string    `json:"type"`
	DeliveryID string   `json:"deliveryId"`
	DriverID  string    `json:"driverId,omitempty"`
	Message   string    `json:"message"`
	Timestamp time.Time `json:"timestamp"`
}

// DispatchStats represents dispatch statistics.
type DispatchStats struct {
	Started     int     `json:"started"`
	Assigned    int     `json:"assigned"`
	Completed   int     `json:"completed"`
	Failed      int     `json:"failed"`
	Retried     int     `json:"retried"`
	SuccessRate float64 `json:"successRate"`
}

// DispatchRedisClient is the Redis client for the dispatch service.
type DispatchRedisClient struct {
	client *redis.Client
}

// NewDispatchRedisClient creates a new DispatchRedisClient.
func NewDispatchRedisClient(client *redis.Client) *DispatchRedisClient {
	return &DispatchRedisClient{client: client}
}

// RecordEvent records a dispatch event to the events list.
func (r *DispatchRedisClient) RecordEvent(ctx context.Context, event DispatchEventEntry) error {
	if event.ID == "" {
		event.ID = uuid.NewString()
	}
	if event.Timestamp.IsZero() {
		event.Timestamp = time.Now()
	}
	data, err := json.Marshal(event)
	if err != nil {
		return err
	}
	pipe := r.client.TxPipeline()
	pipe.LPush(ctx, "dispatch:events", data)
	pipe.LTrim(ctx, "dispatch:events", 0, 199)
	_, err = pipe.Exec(ctx)
	return err
}

// IncrementStat increments a dispatch statistic counter.
func (r *DispatchRedisClient) IncrementStat(ctx context.Context, name string) error {
	return r.client.HIncrBy(ctx, "dispatch:stats", name, 1).Err()
}

// GetRecentEvents returns recent dispatch events from the list.
func (r *DispatchRedisClient) GetRecentEvents(ctx context.Context, limit int) ([]DispatchEventEntry, error) {
	values, err := r.client.LRange(ctx, "dispatch:events", 0, int64(limit-1)).Result()
	if err != nil {
		return nil, err
	}
	events := make([]DispatchEventEntry, 0, len(values))
	for _, value := range values {
		var event DispatchEventEntry
		if err := json.Unmarshal([]byte(value), &event); err == nil {
			events = append(events, event)
		}
	}
	return events, nil
}

// GetStats returns dispatch statistics.
func (r *DispatchRedisClient) GetStats(ctx context.Context) (DispatchStats, error) {
	values, err := r.client.HGetAll(ctx, "dispatch:stats").Result()
	if err != nil {
		return DispatchStats{}, err
	}
	read := func(name string) int {
		value, _ := strconv.Atoi(values[name])
		return value
	}
	stats := DispatchStats{
		Started: read("started"), Assigned: read("assigned"), Completed: read("completed"),
		Failed: read("failed"), Retried: read("retried"),
	}
	if stats.Started > 0 {
		stats.SuccessRate = float64(stats.Completed) / float64(stats.Started)
	}
	return stats, nil
}

// Event processing tracking

func (r *DispatchRedisClient) IsEventProcessed(ctx context.Context, eventID uuid.UUID) (bool, error) {
	key := fmt.Sprintf("event:processed:%s", eventID.String())
	result, err := r.client.Exists(ctx, key).Result()
	return result > 0, err
}

// MarkEventProcessed marks a delivery event as processed with a 24-hour TTL.
func (r *DispatchRedisClient) MarkEventProcessed(ctx context.Context, eventID uuid.UUID) error {
	key := fmt.Sprintf("event:processed:%s", eventID.String())
	return r.client.Set(ctx, key, "1", 24*time.Hour).Err()
}

// Dispatch locking

func (r *DispatchRedisClient) AcquireDispatchLock(ctx context.Context, deliveryID uuid.UUID) (bool, error) {
	key := fmt.Sprintf("lock:dispatch:%s", deliveryID.String())
	return r.client.SetNX(ctx, key, "1", 30*time.Second).Result()
}

func (r *DispatchRedisClient) ReleaseDispatchLock(ctx context.Context, deliveryID uuid.UUID) error {
	key := fmt.Sprintf("lock:dispatch:%s", deliveryID.String())
	return r.client.Del(ctx, key).Err()
}

// Assignment storage

func (r *DispatchRedisClient) SaveAssignment(ctx context.Context, deliveryID, driverID uuid.UUID) error {
	key := fmt.Sprintf("assignment:%s", deliveryID.String())
	data := map[string]interface{}{
		"delivery_id": deliveryID.String(),
		"driver_id":   driverID.String(),
		"assigned_at": time.Now().Unix(),
		"status":      "PENDING",
	}
	dataJSON, err := json.Marshal(data)
	if err != nil {
		return err
	}
	return r.client.Set(ctx, key, dataJSON, 24*time.Hour).Err()
}

func (r *DispatchRedisClient) GetAssignment(ctx context.Context, deliveryID uuid.UUID) (*model.DispatchAssignment, error) {
	key := fmt.Sprintf("assignment:%s", deliveryID.String())
	data, err := r.client.Get(ctx, key).Result()
	if err == redis.Nil {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	var assignment model.DispatchAssignment
	if err := json.Unmarshal([]byte(data), &assignment); err != nil {
		return nil, err
	}
	return &assignment, nil
}

// Saga state management

func (r *DispatchRedisClient) SaveSaga(ctx context.Context, saga *model.AssignmentSaga) error {
	key := fmt.Sprintf("saga:%s", saga.SagaID.String())
	data, err := json.Marshal(saga)
	if err != nil {
		return err
	}
	return r.client.Set(ctx, key, data, 24*time.Hour).Err()
}

func (r *DispatchRedisClient) GetSaga(ctx context.Context, sagaID uuid.UUID) (*model.AssignmentSaga, error) {
	key := fmt.Sprintf("saga:%s", sagaID.String())
	data, err := r.client.Get(ctx, key).Result()
	if err == redis.Nil {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	var saga model.AssignmentSaga
	if err := json.Unmarshal([]byte(data), &saga); err != nil {
		return nil, err
	}
	return &saga, nil
}

func (r *DispatchRedisClient) UpdateSagaState(ctx context.Context, sagaID uuid.UUID, state model.SagaState) error {
	saga, err := r.GetSaga(ctx, sagaID)
	if err != nil {
		return err
	}
	if saga == nil {
		return fmt.Errorf("saga not found: %s", sagaID)
	}

	saga.State = state
	saga.UpdatedAt = time.Now()
	if state == model.SagaStateCompleted || state == model.SagaStateFailed {
		now := time.Now()
		saga.CompletedAt = &now
	}
	return r.SaveSaga(ctx, saga)
}

// Dead Letter Queue

func (r *DispatchRedisClient) AddToDLQ(ctx context.Context, event *model.DeadLetterEvent) error {
	key := fmt.Sprintf("dlq:%s", event.OriginalTopic)
	data, err := json.Marshal(event)
	if err != nil {
		return err
	}
	return r.client.LPush(ctx, key, data).Err()
}

func (r *DispatchRedisClient) GetDLQEvents(ctx context.Context, topic string, limit int64) ([]*model.DeadLetterEvent, error) {
	key := fmt.Sprintf("dlq:%s", topic)
	values, err := r.client.LRange(ctx, key, 0, limit-1).Result()
	if err != nil {
		return nil, err
	}

	var events []*model.DeadLetterEvent
	for _, v := range values {
		var event model.DeadLetterEvent
		if err := json.Unmarshal([]byte(v), &event); err == nil {
			events = append(events, &event)
		}
	}
	return events, nil
}

func (r *DispatchRedisClient) RemoveFromDLQ(ctx context.Context, topic string, event *model.DeadLetterEvent) error {
	key := fmt.Sprintf("dlq:%s", topic)
	data, err := json.Marshal(event)
	if err != nil {
		return err
	}
	return r.client.LRem(ctx, key, 1, data).Err()
}

// Retry tracking

func (r *DispatchRedisClient) IncrementRetryCount(ctx context.Context, eventID uuid.UUID) (int, error) {
	key := fmt.Sprintf("retry:%s", eventID.String())
	count, err := r.client.Incr(ctx, key).Result()
	if err != nil {
		return 0, err
	}
	r.client.Expire(ctx, key, 24*time.Hour)
	return int(count), err
}

func (r *DispatchRedisClient) GetRetryCount(ctx context.Context, eventID uuid.UUID) (int, error) {
	key := fmt.Sprintf("retry:%s", eventID.String())
	count, err := r.client.Get(ctx, key).Int()
	if err == redis.Nil {
		return 0, nil
	}
	return count, err
}

// --- Scheduled retry scheduling using Redis sorted set ---

// ScheduleRetry adds a retry event to the sorted set with a score for timing.
// The score should be the unix nanosecond timestamp when the retry should be processed.
func (r *DispatchRedisClient) ScheduleRetry(ctx context.Context, eventID uuid.UUID, score float64) error {
	key := scheduledRetriesKey
	// ZAdd adds the member with the given score
	return r.client.ZAdd(ctx, key, &redis.Z{Score: score, Member: eventID.String()}).Err()
}

// GetDueRetries returns all scheduled retries that are due for processing.
// It scans all members of the sorted set and checks if their score (retry time)
// is <= current time. Due retries are NOT removed from the set - the caller should
// call ClearScheduledRetry for each processed event.
func (r *DispatchRedisClient) GetDueRetries(ctx context.Context) ([]string, error) {
	// ZRange returns all members from the sorted set (no score filtering in Redis)
	members, err := r.client.ZRange(ctx, scheduledRetriesKey, 0, -1).Result()
	if err != nil {
		return nil, err
	}

	var dueIDs []string
	now := float64(time.Now().UnixNano())
	for _, member := range members {
		// Get the score (retry time) for each member
		scoref := r.client.ZScore(ctx, scheduledRetriesKey, member).Val()
		// Due if score <= current time
		if scoref <= now {
			dueIDs = append(dueIDs, member)
		}
	}
	return dueIDs, nil
}

// ClearScheduledRetry removes a retry event from the sorted set.
func (r *DispatchRedisClient) ClearScheduledRetry(ctx context.Context, eventID uuid.UUID) error {
	key := scheduledRetriesKey
	// ZRem removes the member from the sorted set
	return r.client.ZRem(ctx, key, eventID.String()).Err()
}