package com.plastyfreddy.icons.catalog;

import com.plastyfreddy.icons.auth.domain.User;
import com.plastyfreddy.icons.auth.domain.UserRepository;
import com.plastyfreddy.icons.catalog.domain.*;
import com.plastyfreddy.icons.catalog.dto.StockMovementResponse;
import com.plastyfreddy.icons.notifications.NotificationService;
import com.plastyfreddy.icons.notifications.domain.NotificationType;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.security.CurrentUser;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import com.plastyfreddy.icons.shared.web.PageResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class StockService {

    private static final String MANAGER_ROLE = "gerencial";
    private static final String ADMIN_ROLE = "administrativo";

    private final ProductRepository productRepository;
    private final StockMovementRepository movementRepository;
    private final NotificationService notificationService;
    private final UserRepository userRepository;

    @Transactional
    public void adjustStock(Long productId, MovementType type, int quantity,
                            String referenceType, Long referenceId, String notes) {
        Long tenantId = TenantContext.require();
        Product product = productRepository.findForUpdate(productId, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Producto", productId));

        int previousStock = product.getStock();
        int newStock = switch (type) {
            case PURCHASE_IN, ADJUSTMENT_IN, RETURN_IN, INITIAL, PACKAGE_BREAK_IN -> previousStock + quantity;
            case SALE_OUT, ADJUSTMENT_OUT, PACKAGE_BREAK_OUT -> {
                if (previousStock < quantity) {
                    throw new BusinessException("Stock insuficiente para %s (disponible: %d, solicitado: %d)"
                        .formatted(product.getReference(), previousStock, quantity));
                }
                yield previousStock - quantity;
            }
        };

        product.setStock(newStock);

        StockMovement movement = StockMovement.builder()
            .tenantId(tenantId)
            .productId(productId)
            .type(type)
            .quantity(quantity)
            .stockAfter(newStock)
            .referenceType(referenceType)
            .referenceId(referenceId)
            .notes(notes)
            .createdBy(CurrentUser.getUsername())
            .build();
        movementRepository.save(movement);

        notifyStockThresholdIfNeeded(tenantId, product, previousStock, newStock, product.getMinStock());
    }

    void notifyStockThresholdIfNeeded(Long tenantId, Product product, int previousStock, int newStock, int previousMinStock) {
        int minStock = product.getMinStock();

        boolean becameOutOfStock = previousStock > 0 && newStock == 0;
        boolean wasOutOfStock = previousStock == 0;
        boolean wasLowStock = previousMinStock > 0 && previousStock > 0 && previousStock <= previousMinStock;
        boolean isLowStock = minStock > 0 && newStock > 0 && newStock <= minStock;

        boolean becameLowStock = isLowStock && !wasLowStock && !wasOutOfStock;
        // Also notify low stock when it comes back from out-of-stock but still below/equal min.
        boolean restockedButStillLow = wasOutOfStock && isLowStock;

        if (!becameOutOfStock && !becameLowStock && !restockedButStillLow) {
            return;
        }

        List<User> recipients = userRepository.findByTenantIdAndRoleNameIn(
            tenantId, List.of(MANAGER_ROLE, ADMIN_ROLE));
        if (recipients.isEmpty()) {
            return;
        }

        String productLabel = product.getReference();

        String title;
        String description;
        if (becameOutOfStock) {
            title = "Producto agotado";
            description = "El producto " + productLabel + " se agotó (stock: 0).";
        } else {
            title = "Stock bajo";
            description = "El producto " + productLabel + " llegó a stock bajo (stock actual: "
                + newStock + ", mínimo: " + minStock + ").";
        }

        String link = "/products";
        for (User recipient : recipients) {
            notificationService.send(tenantId, recipient.getId(), NotificationType.STOCK, title, description, link);
        }

        log.info("Notificación de stock enviada para producto {} ({} -> {}) a {} usuario(s).",
            product.getId(), previousStock, newStock, recipients.size());
    }

    @Transactional(readOnly = true)
    public PageResponse<StockMovementResponse> getMovements(Long productId, Pageable pageable) {
        Long tenantId = TenantContext.require();
        productRepository.findByIdAndTenantIdAndDeletedAtIsNull(productId, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Producto", productId));

        var page = movementRepository
            .findByTenantIdAndProductIdOrderByCreatedAtDesc(tenantId, productId, pageable)
            .map(m -> new StockMovementResponse(
                m.getId(),
                m.getType().name(),
                m.getQuantity(),
                m.getStockAfter(),
                m.getReferenceType(),
                m.getReferenceId(),
                m.getNotes(),
                m.getCreatedBy(),
                m.getCreatedAt()
            ));
        return PageResponse.from(page);
    }
}
