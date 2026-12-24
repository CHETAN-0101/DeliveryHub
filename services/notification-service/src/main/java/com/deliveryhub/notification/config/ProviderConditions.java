package com.deliveryhub.notification.config;

import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.util.StringUtils;

// Compose supplies empty strings for optional credentials.
public final class ProviderConditions {
    private ProviderConditions() {}

    public static class SendGrid implements Condition {
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            return StringUtils.hasText(context.getEnvironment().getProperty("notification.sendgrid.api-key"));
        }
    }

    public static class Twilio implements Condition {
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            var env = context.getEnvironment();
            return StringUtils.hasText(env.getProperty("notification.twilio.account-sid"))
                    && StringUtils.hasText(env.getProperty("notification.twilio.auth-token"));
        }
    }

    public static class Firebase implements Condition {
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            var env = context.getEnvironment();
            return StringUtils.hasText(env.getProperty("notification.firebase.project-id"))
                    && StringUtils.hasText(env.getProperty("notification.firebase.credentials-path"));
        }
    }
}
