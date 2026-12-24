package com.deliveryhub.notification.config;

import com.deliveryhub.notification.domain.model.NotificationChannel;
import com.deliveryhub.notification.domain.provider.MockNotificationProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConditionalOnProperty(name = "notification.mock.enabled", havingValue = "true")
public class MockProviderConfig {
    @Bean
    MockNotificationProvider mockEmail() {
        return new MockNotificationProvider(NotificationChannel.EMAIL);
    }

    @Bean
    MockNotificationProvider mockSms() {
        return new MockNotificationProvider(NotificationChannel.SMS);
    }

    @Bean
    MockNotificationProvider mockPush() {
        return new MockNotificationProvider(NotificationChannel.PUSH);
    }
}
