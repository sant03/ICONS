package com.plastyfreddy.icons.notifications;

import com.plastyfreddy.icons.businessline.domain.BusinessLineRepository;
import com.plastyfreddy.icons.notifications.domain.Notification;
import com.plastyfreddy.icons.notifications.domain.NotificationRepository;
import com.plastyfreddy.icons.notifications.domain.NotificationType;
import com.plastyfreddy.icons.notifications.domain.PushSubscription;
import com.plastyfreddy.icons.notifications.domain.PushSubscriptionRepository;
import com.plastyfreddy.icons.notifications.dto.NotificationResponse;
import com.plastyfreddy.icons.notifications.dto.PushSubscriptionRequest;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.security.CurrentUser;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.concurrent.CompletableFuture;

@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final PushSubscriptionRepository pushSubscriptionRepository;
    private final PushSenderService pushSender;
    private final BusinessLineRepository businessLineRepository;

    @Transactional(readOnly = true)
    public Page<NotificationResponse> list(String filter, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Long userId = CurrentUser.getUserId();

        Page<Notification> page;
        if ("unread".equalsIgnoreCase(filter)) {
            page = notificationRepository.findByTenantIdAndUserIdAndReadFalseOrderByCreatedAtDesc(tenantId, userId, pageable);
        } else {
            page = notificationRepository.findByTenantIdAndUserIdOrderByCreatedAtDesc(tenantId, userId, pageable);
        }
        return page.map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public long unreadCount() {
        Long tenantId = TenantContext.require();
        Long userId = CurrentUser.getUserId();
        return notificationRepository.countByTenantIdAndUserIdAndReadFalse(tenantId, userId);
    }

    @Transactional
    public void markAsRead(Long id) {
        Long tenantId = TenantContext.require();
        Notification notification = notificationRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Notificación", id));
        notification.markAsRead();
    }

    @Transactional
    public void markAllAsRead() {
        Long tenantId = TenantContext.require();
        Long userId = CurrentUser.getUserId();
        notificationRepository.markAllAsReadByUser(tenantId, userId);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        Notification notification = notificationRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Notificación", id));
        notificationRepository.delete(notification);
    }

    @Transactional
    public void clearAll() {
        Long tenantId = TenantContext.require();
        Long userId = CurrentUser.getUserId();
        notificationRepository.deleteAllByTenantIdAndUserId(tenantId, userId);
    }

    @Transactional
    public void send(Long tenantId, Long userId, NotificationType type,
                     String title, String description, String link) {
        Long blId = BusinessLineContext.get();
        String blName = null;
        if (blId != null) {
            blName = businessLineRepository.findByIdAndTenantIdAndDeletedAtIsNull(blId, tenantId)
                .map(bl -> bl.getName())
                .orElse(null);
        }

        Notification notification = Notification.builder()
            .tenantId(tenantId)
            .userId(userId)
            .title(title)
            .description(description)
            .type(type.name().toLowerCase())
            .link(link)
            .businessLineName(blName)
            .build();
        notificationRepository.save(notification);

        String typeName = type.name().toLowerCase();
        CompletableFuture.runAsync(() ->
            pushSender.sendPush(tenantId, userId, title, description, link, typeName));
    }

    @Transactional
    public void subscribe(Long tenantId, Long userId, PushSubscriptionRequest req, String userAgent) {
        pushSubscriptionRepository.findByTenantIdAndEndpoint(tenantId, req.endpoint())
            .ifPresentOrElse(
                existing -> {
                    existing.setP256dh(req.p256dh());
                    existing.setAuth(req.auth());
                    existing.setUserId(userId);
                    existing.setUserAgent(userAgent);
                },
                () -> pushSubscriptionRepository.save(PushSubscription.builder()
                    .tenantId(tenantId)
                    .userId(userId)
                    .endpoint(req.endpoint())
                    .p256dh(req.p256dh())
                    .auth(req.auth())
                    .userAgent(userAgent)
                    .build())
            );
    }

    @Transactional
    public void unsubscribe(Long tenantId, String endpoint) {
        pushSubscriptionRepository.deleteByTenantIdAndEndpoint(tenantId, endpoint);
    }

    private NotificationResponse toResponse(Notification n) {
        return new NotificationResponse(
            n.getId(), n.getTitle(), n.getDescription(),
            n.getType(), n.isRead(), n.getLink(), n.getBusinessLineName(), n.getCreatedAt()
        );
    }
}
