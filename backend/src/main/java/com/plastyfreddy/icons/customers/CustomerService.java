package com.plastyfreddy.icons.customers;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.customers.domain.Customer;
import com.plastyfreddy.icons.customers.domain.CustomerRepository;
import com.plastyfreddy.icons.customers.dto.*;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CustomerService {

    private final CustomerRepository customerRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<CustomerResponse> list(String search, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Page<Customer> page = (search != null && !search.isBlank())
            ? customerRepository.searchByTenantId(tenantId, search.trim(), pageable)
            : customerRepository.findByTenantIdAndDeletedAtIsNull(tenantId, pageable);
        return page.map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public CustomerResponse getById(Long id) {
        return toResponse(findOrFail(id));
    }

    @Transactional
    public CustomerResponse create(CreateCustomerRequest request) {
        Long tenantId = TenantContext.require();
        String docId = blankToNull(request.docId());

        if (docId != null) {
            if (customerRepository.existsByTenantIdAndDocIdAndDeletedAtIsNull(tenantId, docId)) {
                throw BusinessException.conflict("Ya existe un cliente con ese documento");
            }
        }

        Customer customer = Customer.builder()
            .name(request.name())
            .docId(docId)
            .phone(blankToNull(request.phone()))
            .email(blankToNull(request.email()))
            .address(blankToNull(request.address()))
            .build();
        customer = customerRepository.save(customer);
        auditService.log("CREATE", "CONTACTS", "Customer", customer.getId(),
            "Cliente creado: " + customer.getName(), null);
        return toResponse(customer);
    }

    @Transactional
    public CustomerResponse update(Long id, UpdateCustomerRequest request) {
        Long tenantId = TenantContext.require();
        Customer customer = findOrFail(id);

        if (request.name() != null) customer.setName(request.name().trim());
        if (request.docId() != null) {
            String docId = normalize(request.docId());
            if (docId != null && !docId.equals(customer.getDocId()) &&
                customerRepository.existsByTenantIdAndDocIdAndDeletedAtIsNull(tenantId, docId)) {
                throw BusinessException.conflict("Ya existe un cliente con ese documento");
            }
            customer.setDocId(docId);
        }
        if (request.phone() != null) customer.setPhone(normalize(request.phone()));
        if (request.email() != null) customer.setEmail(normalize(request.email()));
        if (request.address() != null) customer.setAddress(normalize(request.address()));
        if (request.avatarUrl() != null) customer.setAvatarUrl(normalize(request.avatarUrl()));

        CustomerResponse response = toResponse(customer);
        auditService.log("UPDATE", "CONTACTS", "Customer", customer.getId(),
            "Cliente actualizado: " + customer.getName(), null);
        return response;
    }

    @Transactional
    public void delete(Long id) {
        Customer customer = findOrFail(id);
        customer.softDelete();
        auditService.log("DELETE", "CONTACTS", "Customer", customer.getId(),
            "Cliente eliminado: " + customer.getName(), null);
    }

    private Customer findOrFail(Long id) {
        Long tenantId = TenantContext.require();
        return customerRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Cliente", id));
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s;
    }

    private CustomerResponse toResponse(Customer c) {
        return new CustomerResponse(
            c.getId(), c.getName(), c.getDocId(), c.getPhone(),
            c.getEmail(), c.getAddress(), c.getAvatarUrl(), c.getCreatedAt()
        );
    }

    private String normalize(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
