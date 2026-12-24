package com.deliveryhub.notification.config;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;
import com.sendgrid.SendGrid;
import com.twilio.Twilio;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Bean;
import org.springframework.util.StringUtils;
import org.springframework.context.annotation.Configuration;

import jakarta.annotation.PostConstruct;
import java.io.FileInputStream;
import java.io.IOException;

@Configuration
public class NotificationProviderConfig {

    private static final Logger log = LoggerFactory.getLogger(NotificationProviderConfig.class);

    private final NotificationProviderProperties properties;

    @Autowired
    public NotificationProviderConfig(NotificationProviderProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    public void init() {
        if (StringUtils.hasText(properties.getTwilio().getAccountSid()) && StringUtils.hasText(properties.getTwilio().getAuthToken())) {
            Twilio.init(properties.getTwilio().getAccountSid(), properties.getTwilio().getAuthToken());
            log.info("Twilio initialized");
        } else {
            log.warn("Twilio credentials not configured");
        }

        if (StringUtils.hasText(properties.getFirebase().getProjectId()) && StringUtils.hasText(properties.getFirebase().getCredentialsPath())) {
            try (FileInputStream serviceAccount = new FileInputStream(properties.getFirebase().getCredentialsPath())) {
                FirebaseOptions options = FirebaseOptions.builder()
                        .setCredentials(GoogleCredentials.fromStream(serviceAccount))
                        .setProjectId(properties.getFirebase().getProjectId())
                        .build();
                if (FirebaseApp.getApps().isEmpty()) {
                    FirebaseApp.initializeApp(options);
                }
                log.info("Firebase initialized for project: {}", properties.getFirebase().getProjectId());
            } catch (IOException e) {
                log.error("Failed to initialize Firebase: {}", e.getMessage());
            }
        } else {
            log.warn("Firebase credentials not configured");
        }
    }

    @Bean
    @Conditional(ProviderConditions.SendGrid.class)
    public SendGrid sendGrid() {
        return new SendGrid(properties.getSendgrid().getApiKey());
    }

    @Bean
    @Conditional(ProviderConditions.Firebase.class)
    public FirebaseMessaging firebaseMessaging() {
        return FirebaseMessaging.getInstance();
    }
}