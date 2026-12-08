package com.plastyfreddy.icons.businessline;

import com.plastyfreddy.icons.businessline.domain.BusinessLine;
import com.plastyfreddy.icons.businessline.domain.BusinessLineRepository;
import com.plastyfreddy.icons.businessline.dto.*;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class BusinessLineService {

    private final BusinessLineRepository businessLineRepository;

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
            .build();
        bl = businessLineRepository.save(bl);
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

        return toResponse(bl);
    }

    @Transactional
    public void delete(Long id) {
        BusinessLine bl = findOrFail(id);
        bl.softDelete();
    }

    private BusinessLine findOrFail(Long id) {
        Long tenantId = TenantContext.require();
        return businessLineRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Línea de negocio", id));
    }

    private BusinessLineResponse toResponse(BusinessLine bl) {
        return new BusinessLineResponse(
            bl.getId(),
            bl.getName(),
            bl.getDescription(),
            bl.getColor(),
            bl.getStatus(),
            bl.getCreatedAt()
        );
    }
}
