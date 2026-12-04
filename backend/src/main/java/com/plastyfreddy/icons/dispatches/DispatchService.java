package com.plastyfreddy.icons.dispatches;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.auth.domain.User;
import com.plastyfreddy.icons.auth.domain.UserRepository;
import com.plastyfreddy.icons.dispatches.domain.*;
import com.plastyfreddy.icons.dispatches.dto.*;
import com.plastyfreddy.icons.sales.domain.CustomerOrder;
import com.plastyfreddy.icons.sales.domain.CustomerOrderRepository;
import com.plastyfreddy.icons.sequence.SequenceService;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.security.CurrentUser;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class DispatchService {

    private final DispatchRepository dispatchRepository;
    private final DeliveryDriverRepository driverRepository;
    private final UserRepository userRepository;
    private final SequenceService sequenceService;
    private final CustomerOrderRepository customerOrderRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<DispatchResponse> list(String search, String status, Pageable pageable) {
        Long tenantId = TenantContext.require();

        Page<Dispatch> page;
        if (search != null && !search.isBlank()) {
            page = dispatchRepository.searchByTenantId(tenantId, search.trim(), pageable);
        } else if (status != null) {
            page = dispatchRepository.findByTenantIdAndStatus(
                tenantId, DispatchStatus.valueOf(status), pageable);
        } else {
            page = dispatchRepository.findByTenantIdOrderByScheduledDateDescCreatedAtDesc(tenantId, pageable);
        }
        return page.map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public DispatchResponse getById(Long id) {
        Long tenantId = TenantContext.require();
        Dispatch dispatch = dispatchRepository.findByIdAndTenantIdWithDetails(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Despacho", id));
        return toResponse(dispatch);
    }

    @Transactional
    public DispatchResponse create(CreateDispatchRequest request) {
        Long tenantId = TenantContext.require();
        if (request.orderId() != null && dispatchRepository.existsByTenantIdAndOrderId(tenantId, request.orderId())) {
            throw new BusinessException("Ya existe un despacho para este pedido");
        }
        String code = sequenceService.nextCode("DISPATCH");

        Dispatch dispatch = Dispatch.builder()
            .code(code)
            .orderId(request.orderId())
            .orderNumber(request.orderNumber())
            .client(request.client())
            .address(request.address())
            .phone(request.phone())
            .zone(request.zone())
            .units(request.units())
            .totalAmount(request.totalAmount() != null ? request.totalAmount() : java.math.BigDecimal.ZERO)
            .priority(request.priority() != null ? DispatchPriority.valueOf(request.priority()) : DispatchPriority.NORMAL)
            .scheduledDate(request.scheduledDate())
            .notes(request.notes())
            .build();

        if (request.driverId() != null) {
            DeliveryDriver driver = driverRepository.findByIdAndTenantId(request.driverId(), tenantId)
                .orElseThrow(() -> BusinessException.notFound("Conductor", request.driverId()));
            dispatch.setDriver(driver);
            dispatch.setStatus(DispatchStatus.ASIGNADO);
            dispatch.setAssignedAt(Instant.now());
        }

        DispatchHistory entry = DispatchHistory.builder()
            .event("Despacho creado")
            .actor(CurrentUser.getUsername())
            .build();
        dispatch.addHistory(entry);

        dispatch = dispatchRepository.save(dispatch);
        auditService.log("CREATE", "DISPATCHES", "Dispatch", dispatch.getId(),
            "Despacho creado: " + dispatch.getCode(), null);
        return toResponse(dispatch);
    }

    @Transactional
    public DispatchResponse assignDriver(Long id, AssignDriverRequest request) {
        Long tenantId = TenantContext.require();
        Dispatch dispatch = dispatchRepository.findByIdAndTenantIdWithDetails(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Despacho", id));

        DeliveryDriver driver = resolveDriver(tenantId, request);

        dispatch.setDriver(driver);
        dispatch.setStatus(DispatchStatus.ASIGNADO);
        dispatch.setAssignedAt(Instant.now());

        DispatchHistory entry = DispatchHistory.builder()
            .event("Asignado a " + driver.getName())
            .actor(CurrentUser.getUsername())
            .build();
        dispatch.addHistory(entry);

        auditService.log("UPDATE", "DISPATCHES", "Dispatch", dispatch.getId(),
            "Despacho asignado: " + dispatch.getCode(), null);
        return toResponse(dispatch);
    }

    private DeliveryDriver resolveDriver(Long tenantId, AssignDriverRequest request) {
        if (request.driverId() != null) {
            return driverRepository.findByIdAndTenantId(request.driverId(), tenantId)
                .orElseThrow(() -> BusinessException.notFound("Conductor", request.driverId()));
        }
        if (request.userId() != null) {
            User user = userRepository.findById(request.userId())
                .orElseThrow(() -> BusinessException.notFound("Usuario", request.userId()));
            if (!tenantId.equals(user.getTenantId())) {
                throw BusinessException.notFound("Usuario", request.userId());
            }
            String name = user.getFullName() != null && !user.getFullName().isBlank() ? user.getFullName() : user.getUsername();
            return driverRepository.findByTenantIdAndNameIgnoreCase(tenantId, name)
                .orElseGet(() -> driverRepository.save(DeliveryDriver.builder()
                    .name(name)
                    .phone(user.getPhone())
                    .avatarInitials(buildInitials(name))
                    .status(DriverStatus.DISPONIBLE)
                    .build()));
        }
        throw new BusinessException("Debe seleccionar un domiciliario");
    }

    private String buildInitials(String name) {
        if (name == null || name.isBlank()) return "??";
        String[] parts = name.trim().split("\\s+");
        if (parts.length == 1) return parts[0].substring(0, Math.min(2, parts[0].length())).toUpperCase();
        return (parts[0].charAt(0) + "" + parts[parts.length - 1].charAt(0)).toUpperCase();
    }

    @Transactional
    public DispatchResponse updateStatus(Long id, String status, String rejectionReason) {
        Long tenantId = TenantContext.require();
        Dispatch dispatch = dispatchRepository.findByIdAndTenantIdWithDetails(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Despacho", id));

        DispatchStatus newStatus = DispatchStatus.valueOf(status);
        dispatch.setStatus(newStatus);

        String actor = CurrentUser.getUsername();
        if (dispatch.getDriver() != null &&
            (newStatus == DispatchStatus.EN_CAMINO || newStatus == DispatchStatus.ENTREGADO || newStatus == DispatchStatus.RECHAZADO)) {
            actor = dispatch.getDriver().getName();
        }

        String eventText = switch (newStatus) {
            case EN_CAMINO -> "Domiciliario inició ruta de entrega";
            case ENTREGADO -> "Entrega confirmada";
            case RECHAZADO -> rejectionReason != null ? "Rechazado: " + rejectionReason : "Entrega rechazada";
            default -> "Estado actualizado a " + newStatus;
        };

        if (newStatus == DispatchStatus.RECHAZADO) {
            dispatch.setRejectedByDriver(actor);
            dispatch.setRejectionReason(rejectionReason);
            dispatch.setDriver(null);
            dispatch.setAssignedAt(null);
        }

        if (newStatus == DispatchStatus.ENTREGADO && dispatch.getOrderId() != null) {
            customerOrderRepository.findByIdAndTenantId(dispatch.getOrderId(), tenantId)
                .ifPresent(order -> {
                    order.setStatus("COMPLETED");
                    order.setAvailableForDispatch(false);
                });
        }

        DispatchHistory entry = DispatchHistory.builder()
            .event(eventText)
            .actor(actor)
            .build();
        dispatch.addHistory(entry);

        auditService.log("STATUS", "DISPATCHES", "Dispatch", dispatch.getId(),
            "Despacho " + dispatch.getCode() + ": " + eventText, null);
        return toResponse(dispatch);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        Dispatch dispatch = dispatchRepository.findByIdAndTenantIdWithDetails(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Despacho", id));
        auditService.log("DELETE", "DISPATCHES", "Dispatch", dispatch.getId(),
            "Despacho eliminado: " + dispatch.getCode(), null);
        dispatchRepository.delete(dispatch);
    }

    private DispatchResponse toResponse(Dispatch d) {
        var historyItems = d.getHistory().stream()
            .map(h -> new DispatchHistoryResponse(h.getId(), h.getTimestamp(), h.getEvent(), h.getActor()))
            .toList();

        return new DispatchResponse(
            d.getId(), d.getCode(), d.getOrderId(), d.getOrderNumber(),
            d.getClient(), d.getAddress(), d.getPhone(), d.getZone(),
            d.getUnits(), d.getTotalAmount(),
            d.getDriver() != null ? d.getDriver().getId() : null,
            d.getDriver() != null ? d.getDriver().getName() : null,
            d.getStatus().name(), d.getPriority().name(),
            d.getScheduledDate(), d.getAssignedAt(),
            d.getRejectedByDriver(), d.getRejectionReason(),
            d.getNotes(), historyItems, d.getCreatedAt()
        );
    }
}
