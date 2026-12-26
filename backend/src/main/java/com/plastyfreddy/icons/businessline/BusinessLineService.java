package com.plastyfreddy.icons.businessline;

import com.plastyfreddy.icons.businessline.domain.BusinessLine;
import com.plastyfreddy.icons.businessline.domain.BusinessLineRepository;
import com.plastyfreddy.icons.businessline.dto.*;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class BusinessLineService {

    private final BusinessLineRepository businessLineRepository;
    private final JdbcTemplate jdbcTemplate;

    @Transactional(readOnly = true)
    public List<BusinessLineResponse> list() {
        Long tenantId = TenantContext.require();
        return businessLineRepository.findByTenantIdAndDeletedAtIsNullOrderByNameAsc(tenantId)
            .stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public BusinessLineResponse getById(Long id) {
        return toResponse(findOrFail(id));
    }

    @Transactional
    public BusinessLineResponse create(CreateBusinessLineRequest request) {
        Long tenantId = TenantContext.require();

        if (businessLineRepository.existsByTenantIdAndNameAndDeletedAtIsNull(tenantId, request.name())) {
            throw BusinessException.conflict("Ya existe una línea de negocio con ese nombre");
        }

        BusinessLine bl = BusinessLine.builder()
            .name(request.name())
            .description(request.description())
            .color(request.color())
            .productionEnabled(Boolean.TRUE.equals(request.productionEnabled()))
            .build();
        bl = businessLineRepository.save(bl);
        if (bl.isProductionEnabled()) {
            validateProductionToggle(bl, true);
        }
        return toResponse(bl);
    }

    @Transactional
    public BusinessLineResponse update(Long id, UpdateBusinessLineRequest request) {
        Long tenantId = TenantContext.require();
        BusinessLine bl = findOrFail(id);

        if (request.name() != null && !request.name().equals(bl.getName())) {
            if (businessLineRepository.existsByTenantIdAndNameAndDeletedAtIsNull(tenantId, request.name())) {
                throw BusinessException.conflict("Ya existe una línea de negocio con ese nombre");
            }
            bl.setName(request.name());
        }

        if (request.description() != null) {
            bl.setDescription(request.description());
        }
        if (request.color() != null) {
            bl.setColor(request.color());
        }
        if (request.productionEnabled() != null
                && request.productionEnabled() != bl.isProductionEnabled()) {
            validateProductionToggle(bl, request.productionEnabled());
            bl.setProductionEnabled(request.productionEnabled());
        }

        return toResponse(bl);
    }

    @Transactional
    public void delete(Long id) {
        BusinessLine bl = findOrFail(id);
        validateNoAssociations(id);
        bl.softDelete();
    }

    /**
     * Production mode can only be enabled on a business line with no commercial activity at all,
     * and can only be disabled while it still has no production data.
     */
    private void validateProductionToggle(BusinessLine bl, boolean enabling) {
        if (enabling) {
            List<String> associations = commercialAssociations(bl.getId());
            if (!associations.isEmpty()) {
                throw BusinessException.conflict(
                    "No se puede activar el modo producción: la línea ya tiene " +
                    String.join(", ", associations) + " asociados. " +
                    "Cree una línea de negocio nueva para producción"
                );
            }
        } else {
            List<String> associations = productionAssociations(bl.getId());
            if (!associations.isEmpty()) {
                throw BusinessException.conflict(
                    "No se puede desactivar el modo producción: la línea ya tiene " +
                    String.join(", ", associations) + " registrados"
                );
            }
        }
    }

    private void validateNoAssociations(Long businessLineId) {
        List<String> associations = new ArrayList<>();
        associations.addAll(commercialAssociations(businessLineId));
        associations.addAll(productionAssociations(businessLineId));

        if (!associations.isEmpty()) {
            throw BusinessException.conflict(
                "No se puede eliminar la línea de negocio porque tiene " +
                String.join(", ", associations) + " asociados"
            );
        }
    }

    private List<String> commercialAssociations(Long blId) {
        List<String> associations = new ArrayList<>();
        addIfPresent(associations, "productos", "product_business_lines", "business_line_id", blId);
        addIfPresent(associations, "categorías", "category_business_lines", "business_line_id", blId);
        addIfPresent(associations, "stock de productos", "product_stock", "business_line_id", blId);
        addIfPresent(associations, "ventas", "sales", "business_line_id", blId);
        addIfPresent(associations, "pedidos", "customer_orders", "business_line_id", blId);
        addIfPresent(associations, "órdenes de compra", "purchase_orders", "business_line_id", blId);
        addIfPresent(associations, "compras", "purchases", "business_line_id", blId);
        addIfPresent(associations, "reglas programadas",
            "scheduled_purchase_order_rules", "business_line_id", blId);
        return associations;
    }

    private List<String> productionAssociations(Long blId) {
        List<String> associations = new ArrayList<>();
        addIfPresent(associations, "materiales de producción", "prod_materials", "business_line_id", blId);
        addIfPresent(associations, "recetas de producción", "prod_recipe", "business_line_id", blId);
        addIfPresent(associations, "metas de producción", "prod_product_settings", "business_line_id", blId);
        addIfPresent(associations, "producciones", "prod_runs", "business_line_id", blId);
        return associations;
    }

    private void addIfPresent(List<String> associations, String label, String table, String column, Long blId) {
        if (countAssoc(table, column, blId) > 0) {
            associations.add(label);
        }
    }

    private long countAssoc(String table, String column, Long blId) {
        String sql = "SELECT COUNT(*) FROM " + table + " WHERE " + column + " = ?";
        Long count = jdbcTemplate.queryForObject(sql, Long.class, blId);
        return count != null ? count : 0;
    }

    private BusinessLine findOrFail(Long id) {
        Long tenantId = TenantContext.require();
        return businessLineRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Línea de negocio", id));
    }

    private BusinessLineResponse toResponse(BusinessLine bl) {
        boolean productionEligible = bl.isProductionEnabled()
            ? productionAssociations(bl.getId()).isEmpty()
            : commercialAssociations(bl.getId()).isEmpty();
        return new BusinessLineResponse(
            bl.getId(),
            bl.getName(),
            bl.getDescription(),
            bl.getColor(),
            bl.getStatus(),
            bl.getCreatedAt(),
            bl.isProductionEnabled(),
            productionEligible
        );
    }
}
