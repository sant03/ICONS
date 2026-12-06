package com.plastyfreddy.icons.suppliers;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.sequence.SequenceService;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import com.plastyfreddy.icons.suppliers.domain.Supplier;
import com.plastyfreddy.icons.suppliers.domain.SupplierRepository;
import com.plastyfreddy.icons.suppliers.dto.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SupplierService {

    private final SupplierRepository supplierRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<SupplierResponse> list(String search, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Page<Supplier> page = (search != null && !search.isBlank())
            ? supplierRepository.searchByTenantId(tenantId, search.trim(), pageable)
            : supplierRepository.findByTenantIdAndDeletedAtIsNull(tenantId, pageable);
        return page.map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public SupplierResponse getById(Long id) {
        return toResponse(findActive(id));
    }

    @Transactional
    public SupplierResponse create(CreateSupplierRequest request) {
        Long tenantId = TenantContext.require();
        Supplier supplier = Supplier.builder()
            .name(request.name().trim())
            .code(sequenceService.nextCode("SUPPLIER"))
            .phone(blankToNull(request.phone()))
            .email(blankToNull(request.email()))
            .address(blankToNull(request.address()))
            .build();
        supplier.setTenantId(tenantId);
        Supplier saved = supplierRepository.save(supplier);
        auditService.log("CREATE", "CONTACTS", "Supplier", saved.getId(),
            "Proveedor creado: " + saved.getName(), null);
        return toResponse(saved);
    }

    @Transactional
    public SupplierResponse update(Long id, UpdateSupplierRequest request) {
        Supplier supplier = findActive(id);
        if (request.name() != null)    supplier.setName(request.name().trim());
        if (request.phone() != null)   supplier.setPhone(blankToNull(request.phone()));
        if (request.email() != null)   supplier.setEmail(blankToNull(request.email()));
        if (request.address() != null) supplier.setAddress(blankToNull(request.address()));
        if (request.avatarUrl() != null) supplier.setAvatarUrl(blankToNull(request.avatarUrl()));
        SupplierResponse response = toResponse(supplierRepository.save(supplier));
        auditService.log("UPDATE", "CONTACTS", "Supplier", supplier.getId(),
            "Proveedor actualizado: " + supplier.getName(), null);
        return response;
    }

    @Transactional
    public void delete(Long id) {
        Supplier supplier = findActive(id);
        supplier.softDelete();
        supplierRepository.save(supplier);
        auditService.log("DELETE", "CONTACTS", "Supplier", supplier.getId(),
            "Proveedor eliminado: " + supplier.getName(), null);
    }

    private Supplier findActive(Long id) {
        Long tenantId = TenantContext.require();
        return supplierRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
            .orElseThrow(() -> new BusinessException("Proveedor no encontrado"));
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s;
    }

    private SupplierResponse toResponse(Supplier s) {
        return new SupplierResponse(
            s.getId(), s.getName(), s.getCode(), s.getPhone(),
            s.getEmail(), s.getAddress(), s.getAvatarUrl(), s.getCreatedAt()
        );
    }
}
