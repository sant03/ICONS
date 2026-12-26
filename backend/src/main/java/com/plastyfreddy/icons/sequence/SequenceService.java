package com.plastyfreddy.icons.sequence;

import com.plastyfreddy.icons.sequence.domain.Sequence;
import com.plastyfreddy.icons.sequence.domain.SequenceRepository;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

@Service
public class SequenceService {

    private static final Map<String, SequenceDef> DEFAULTS = Map.of(
        "SALE",           new SequenceDef("V-", 1L, 6),
        "PURCHASE",       new SequenceDef("C-", 1L, 6),
        "CUSTOMER_ORDER", new SequenceDef("P-", 1L, 6),
        "PURCHASE_ORDER", new SequenceDef("OC-", 1L, 3),
        "PRODUCT",        new SequenceDef("PR-", 1L, 6),
        "SUPPLIER",       new SequenceDef("SP-", 1L, 4),
        "DISPATCH",       new SequenceDef("DSP-", 1L, 3),
        "DAILY_CLOSE",    new SequenceDef("ARQ-", 1L, 6),
        "PRODUCTION_RUN", new SequenceDef("PRD-", 1L, 4)
    );

    private final SequenceRepository sequenceRepository;

    public SequenceService(SequenceRepository sequenceRepository) {
        this.sequenceRepository = sequenceRepository;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public String nextCode(String sequenceName) {
        Long tenantId = TenantContext.require();
        Sequence seq = sequenceRepository.findForUpdate(tenantId, sequenceName)
            .orElseGet(() -> createDefault(tenantId, sequenceName));

        long value = seq.getNextValue();
        seq.setNextValue(value + 1);
        return seq.getPrefix() + String.format("%0" + seq.getPadding() + "d", value);
    }

    private Sequence createDefault(Long tenantId, String sequenceName) {
        SequenceDef def = DEFAULTS.get(sequenceName);
        if (def == null) {
            throw new IllegalStateException(
                "Secuencia '%s' no encontrada para tenant %d".formatted(sequenceName, tenantId));
        }
        try {
            Sequence seq = new Sequence();
            seq.setTenantId(tenantId);
            seq.setName(sequenceName);
            seq.setPrefix(def.prefix());
            seq.setNextValue(def.nextValue());
            seq.setPadding(def.padding());
            sequenceRepository.saveAndFlush(seq);
            return sequenceRepository.findForUpdate(tenantId, sequenceName)
                .orElseThrow(() -> new IllegalStateException(
                    "Secuencia '%s' no encontrada para tenant %d".formatted(sequenceName, tenantId)));
        } catch (DataIntegrityViolationException e) {
            return sequenceRepository.findForUpdate(tenantId, sequenceName)
                .orElseThrow(() -> new IllegalStateException(
                    "Secuencia '%s' no encontrada para tenant %d".formatted(sequenceName, tenantId)));
        }
    }

    private record SequenceDef(String prefix, long nextValue, int padding) {}
}
