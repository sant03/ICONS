# Plan de mejora de rendimiento del servidor (Render Free) — ICONS

> **Objetivo de este documento:** dejar un plan concreto para reducir los reinicios por memoria y el tiempo de “despertar” del backend en Render (plan gratuito), **sin cambiar de stack** y **sin pagar plan**.  
> **Estado:** **Fase 1 implementada en código/config (A, B, C, F, G)**. **Fase 2 pendiente (D: lazy init, E: keep-alive/ping)** por decisión del equipo.

### Estado de implementación

| Medida | Estado | Dónde |
|---|---|---|
| A. Ajuste memoria JVM | ✅ Implementado | `backend/Dockerfile` (ENTRYPOINT) |
| B. Limitar hilos Tomcat | ✅ Implementado | `backend/src/main/resources/application-prod.yml` |
| C. Reducir pool Hikari | ✅ Implementado | `backend/src/main/resources/application-prod.yml` |
| D. Lazy initialization | ⏸️ Pendiente (Fase 2) | — |
| E. Keep-alive / ping externo | ⏸️ Pendiente (Fase 2) | — |
| F. Flags runtime (SerialGC/Xss/egd) | ✅ Implementado | `backend/Dockerfile` (junto con A) |
| G. Observabilidad/verificación | ✅ Preparado (checklist abajo) | Render Dashboard + `/api/v1/actuator/health` (ya permitido) |

---

## 1. Contexto actual

- **Frontend:** Cloudflare Pages
- **Backend:** Render (Web Service, plan free) — Spring Boot 3 / Java 21
- **Base de datos:** TiDB
- **Imágenes:** Backblaze (S3 compatible)
- **Restricción:** no cambiar stack, no pagar plan.

### Síntomas reportados
- Render duerme el servicio tras ~15 min de inactividad (comportamiento esperado del free tier).
- Al despertar, el backend tarda **5–10 minutos** (no ~50 s).
- Render envió aviso: **“Web Service ICONS exceeded its memory limit”** y reinició la instancia automáticamente.

### Evidencia técnica en el repo (relevante)
- `backend/Dockerfile` usa:
  - `ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]`
- En una instancia free de ~512 MB, `MaxRAMPercentage=75.0` permite ~384 MB de heap, dejando poco margen para:
  - Metaspace, Code Cache, hilos, stacks, buffers NIO, overhead del JVM/proceso.
- `backend/src/main/resources/application-prod.yml`:
  - Hikari: `maximum-pool-size: 5`, `minimum-idle: 2` (aceptable, pero se puede ajustar).
  - No hay límites explícitos de hilos Tomcat.
- En `backend/` existen `hs_err_pid*.log` / `replay_pid*.log` (indicio de caídas de JVM en ejecuciones previas).
- Stack actual en backend: Web, JPA, Security, OAuth2 Resource Server, Mail, Actuator, Cache, S3 SDK, Flyway.

**Lectura:** el problema principal probable es **presión de memoria / OOM** (o estar muy cerca del límite), lo que provoca reinicios y hace que el “cold start” se perciba como 5–10 min. El sleep de Render es un problema secundario.

---

## 2. Lo que NO se puede cambiar (sin pagar)

| Tema | Realidad en Render Free |
|---|---|
| Sleep por inactividad | No se puede desactivar. Ocurre tras ~15 min sin tráfico. |
| RAM de la instancia | Límite fijo (instancia free, aprox. 512 MB). No se puede subir sin cambiar plan. |
| Cold start cero | No es posible garantizar 0 s en free; sí se puede reducir/mitigar. |

---

## 3. Medidas propuestas (con pros/contras/tiempos)

> Los tiempos son **estimados** (dependen de red, TiDB, tamaño real del proceso y estado de Render). Deben validarse con métricas/logs.

### Medida A — Ajustar memoria JVM (PRIORIDAD 1)
**Qué es:** bajar el heap y limitar memoria no-heap para caber en 512 MB.

**Cambio propuesto (Dockerfile / env):**
```dockerfile
ENTRYPOINT ["sh", "-c", "java \
  -XX:+UseContainerSupport \
  -XX:MaxRAMPercentage=45.0 \
  -XX:InitialRAMPercentage=10.0 \
  -XX:MaxMetaspaceSize=160m \
  -XX:ReservedCodeCacheSize=32m \
  -Xss256k \
  -XX:+UseSerialGC \
  -Djava.security.egd=file:/dev/./urandom \
  -jar app.jar"]
```

> **Ajuste aplicado tras fallo de deploy:** la primera Fase 1 usó `MaxRAMPercentage=50.0` y `MaxMetaspaceSize=96m`, pero el arranque falló con `OutOfMemoryError: Metaspace` al cargar clases (S3/Storage). Se subió Metaspace a `160m` y se bajó heap a `45%` para balancear en 512 MB.
(Alternativa equivalente: configurar `JAVA_TOOL_OPTIONS` en Render; pero el Dockerfile hoy fija opciones, conviene dejar una sola fuente de verdad.)

| Aspecto | Detalle |
|---|---|
| **Impacto esperado** | Reduce mucho el riesgo de OOM/reinicios. Puede bajar el “despertar” de 5–10 min a un cold start normal (si el OOM era la causa). |
| **Tiempo de arranque** | Similar o levemente mejor. Sin retraso extra por request. |
| **Retraso por request** | **0 ms adicional**. |
| **Pros** | Ataca la causa más probable; bajo costo; sin cambiar stack; mejora estabilidad. |
| **Contras** | Si se baja demasiado el heap, puede aparecer `OutOfMemoryError: Java heap space` bajo carga. Hay que calibrar. |
| **Riesgo** | Medio-bajo (ajuste reversible). |
| **¿Aceptable para ICONS?** | **Sí, totalmente aceptable** (no agrega latencia al usuario; mejora disponibilidad). |

---

### Medida B — Reducir hilos Tomcat (PRIORIDAD 1)
**Qué es:** limitar hilos HTTP para bajar memoria por hilo/stack.

**Cambio propuesto (`application-prod.yml` o env):**
```yaml
server:
  tomcat:
    threads:
      max: 20        # default 200
      min-spare: 2
    max-connections: 50
    accept-count: 20
```

| Aspecto | Detalle |
|---|---|
| **Impacto esperado** | Menor consumo de RAM base y picos más controlados. |
| **Tiempo de arranque** | Puede mejorar levemente. |
| **Retraso por request** | **0 ms** en uso normal. Solo habría espera en cola si llegan >20 requests simultáneos. |
| **Pros** | Simple, seguro para una app interna con pocos usuarios concurrentes. |
| **Contras** | Limita concurrencia alta (poco probable en ICONS). |
| **Riesgo** | Bajo. |
| **¿Aceptable para ICONS?** | **Sí.** ICONS es una app de gestión interna (ventas/pedidos/despachos); 20 hilos simultáneos es más que suficiente. |

---

### Medida C — Reducir pool de conexiones Hikari (PRIORIDAD 1)
**Qué es:** bajar conexiones JDBC activas en memoria.

**Cambio propuesto (`application-prod.yml`):**
```yaml
spring:
  datasource:
    hikari:
      maximum-pool-size: 3
      minimum-idle: 1
      connection-timeout: 30000
```

| Aspecto | Detalle |
|---|---|
| **Impacto esperado** | Menos memoria y menos conexiones abiertas hacia TiDB. |
| **Tiempo de arranque** | Leve mejora. |
| **Retraso por request** | **0 ms** normal. Si 3 requests necesitan DB al mismo tiempo, el 4° espera una conexión libre (normalmente ms). |
| **Pros** | Ahorra RAM y reduce presión sobre TiDB (también free). |
| **Contras** | Con picos de concurrencia DB puede haber espera breve. |
| **Riesgo** | Bajo. |
| **¿Aceptable para ICONS?** | **Sí.** Para el volumen esperado de una operación interna, 3 conexiones suelen ser suficientes. |

---

### Medida D — Lazy Initialization (`spring.main.lazy-initialization=true`) (PRIORIDAD 2)
**Qué es:** Spring crea beans bajo demanda (primer uso) en vez de al arrancar todo.

**Cambio propuesto (`application-prod.yml` o env):**
```yaml
spring:
  main:
    lazy-initialization: true
```

| Aspecto | Detalle |
|---|---|
| **Impacto esperado** | Menor RAM al inicio y arranque más rápido (menos trabajo en boot). |
| **Tiempo de arranque** | **Mejor** (puede bajar notablemente; estimado: 20–40% menos tiempo de startup, depende del caso). |
| **Retraso por request (primera vez)** | **+200 ms a +2 s** en el primer request que “calienta” un flujo/bean. En flujos pesados (JPA/consulta compleja) **hasta 3–5 s** la primera vez. |
| **Retraso por request (siguientes)** | **0 ms adicional**. |
| **Pros** | Ayuda mucho en 512 MB; útil para cold start. |
| **Contras** | La primera llamada de un módulo puede sentirse lenta; errores de configuración pueden aparecer recién en el primer uso (no en boot). |
| **Riesgo** | Medio-bajo (probar módulos clave). |
| **¿Aceptable para ICONS?** | **Generalmente sí, con matiz.** 0.2–2 s en la *primera* acción tras despertar es aceptable para una app interna. 3–5 s es tolerable si ocurre solo una vez. **No es aceptable** si se vuelve constante; pero no debería ser constante. |

**Recomendación:** activarlo solo si A+B+C no alcanzan, o si el cold start sigue alto. Probar en flujos: login, listar ventas, crear venta, conciliación.

---

### Medida E — Keep-alive / ping externo (PRIORIDAD 2)
**Qué es:** un servicio externo hace una petición cada 10–14 min para evitar el sleep.

**Cambio propuesto (sin cambiar código de app):**
- Configurar UptimeRobot / cron-job.org / GitHub Actions (schedule) para hacer:
  - `GET https://<backend>.onrender.com/api/v1/actuator/health` cada 10–14 min.
- Hacerlo solo en horario activo (ej. 7:00–23:00 Colombia) para no consumir horas innecesarias.

| Aspecto | Detalle |
|---|---|
| **Impacto esperado** | Evita que el usuario se encuentre el servicio dormido en horario activo. |
| **Tiempo de arranque** | No mejora el arranque en sí; reduce la frecuencia con que el usuario lo sufre. |
| **Retraso por request** | **0 ms** cuando el servicio ya está caliente. Si se durmió igual (o se reinició por OOM), el usuario verá el cold start completo. |
| **Pros** | Gratis, fácil, sin tocar código; mejora percepción de velocidad. |
| **Contras** | No arregla OOM; consume horas de instancia; si hay fuga de memoria, mantenerlo vivo puede llevar antes al OOM. Depende de un tercero. |
| **Riesgo** | Bajo, pero **solo después de estabilizar memoria (A/B/C)**. |
| **¿Aceptable para ICONS?** | **Sí, como complemento.** Muy útil para que el primer usuario del día no espere. |

---

### Medida F — Ajustes de runtime/Java adicionales (PRIORIDAD 2)
**Qué es:** pequeños ajustes para estabilidad en contenedor pequeño.

**Cambio propuesto:**
- `-XX:+UseSerialGC` (ya incluido en A; GC simple, menor overhead de memoria en heaps pequeños).
- `-Xss256k` (stacks más pequeños por hilo; seguro si no hay recursión profunda).
- `-Djava.security.egd=file:/dev/./urandom` (evita bloqueos por entropía en arranque).
- Opcional: `-XX:MaxDirectMemorySize=32m` si se observan buffers NIO altos.

| Aspecto | Detalle |
|---|---|
| **Impacto esperado** | Menos memoria no-heap y arranque más predecible. |
| **Retraso por request** | **0 ms** (SerialGC en heap pequeño y baja concurrencia suele ir bien). |
| **Pros** | Buen encaje para 1 vCPU/512 MB. |
| **Contras** | SerialGC no escala para alta concurrencia (no aplica a ICONS). `-Xss` muy bajo podría romper llamadas muy profundas (poco probable). |
| **Riesgo** | Bajo. |
| **¿Aceptable para ICONS?** | **Sí.** |

---

### Medida G — Observabilidad y verificación (PRIORIDAD 1, sin riesgo)
**Qué es:** medir antes/después para confirmar causa.

**Acciones:**
- Revisar en Render: **Metrics > Memory/CPU** y ventana del reinicio.
- Revisar **Logs**: `OutOfMemoryError`, `Killed process`, exit code `137`, reinicios repetidos.
- Confirmar que `/api/v1/actuator/health` responde (para ping y monitoreo).
- Registrar tiempo real de cold start (desde request hasta respuesta) antes y después.

**Checklist post-deploy (Fase 1):**
- [ ] Deploy en Render completado con el nuevo `Dockerfile`.
- [ ] `GET https://<backend>.onrender.com/api/v1/actuator/health` responde `200`.
- [ ] En Render Metrics: memoria pico se mantiene por debajo del límite (sin tocar 512 MB).
- [ ] En Logs: no aparecen `OutOfMemoryError` / `Killed` / exit code `137` tras varias horas.
- [ ] Probar cold start real (dejar dormir 20 min, hacer request) y medir tiempo.
- [ ] Probar flujos clave: login, listar ventas, crear venta, conciliación.

| Aspecto | Detalle |
|---|---|
| **Impacto esperado** | Evita “parches a ciegas”. |
| **Retraso por request** | **0**. |
| **Pros** | Sin riesgo, $0. |
| **Contras** | Requiere revisar dashboard/logs manualmente. |
| **Riesgo** | Ninguno. |
| **¿Aceptable para ICONS?** | **Sí, imprescindible.** |

---

### Medida H — Revisiones de código/config (solo si persiste OOM) (PRIORIDAD 3)
**Qué hacer (solo diagnóstico/cambios puntuales si se confirma):**
- Revisar endpoints de subida de imágenes: evitar cargar archivo completo en memoria (usar streaming; ya hay límite 5 MB).
- Revisar consultas que carguen listas grandes sin paginación.
- Revisar cachés en memoria sin límite.
- Confirmar que el scheduler (`purchase-orders`) no ejecute trabajos pesados en paralelo.
- Considerar desactivar scheduler en prod si no se usa: `PURCHASE_ORDERS_SCHEDULER_ENABLED=false`.

| Aspecto | Detalle |
|---|---|
| **Impacto esperado** | Elimina fugas/picos reales si existen. |
| **Retraso por request** | Depende del cambio; normalmente 0 o mejora. |
| **Riesgo** | Variable (requiere validar funcionalidad). |
| **¿Aceptable para ICONS?** | **Sí**, pero solo donde aplique. |

---

## 4. Resumen comparativo

| Medida | Ahorro RAM | Mejora cold start | Retraso extra al usuario | Riesgo | Recomendación |
|---|---:|---:|---:|---:|---|
| A. JVM memoria (50% + límites) | Alto | Alto (si OOM era la causa) | **0 ms** | Bajo-medio | **Hacer ya** |
| B. Tomcat threads (20) | Medio | Bajo | **0 ms** (normal) | Bajo | **Hacer ya** |
| C. Hikari pool (3/1) | Bajo-medio | Bajo | **0 ms** (normal) | Bajo | **Hacer ya** |
| D. Lazy init | Medio | Medio-alto | **200 ms–2 s primera vez** (hasta 3–5 s en casos pesados) | Medio-bajo | **Probar después** |
| E. Ping keep-alive (horario activo) | Ninguno | Percibido (evita sleep) | **0 ms** cuando caliente | Bajo | **Después de A/B/C** |
| F. Flags runtime (SerialGC/Xss) | Bajo-medio | Bajo | **0 ms** | Bajo | **Junto con A** |
| G. Métricas/logs | N/A | N/A | **0 ms** | Ninguno | **Hacer siempre** |
| H. Revisión código (si persiste) | Variable | Variable | Variable | Variable | **Solo si hace falta** |

---

## 5. ¿Los retrasos son aceptables para ICONS?

| Retraso | ¿Aceptable? | Por qué |
|---|---|---|
| **0 ms** (A/B/C/F/G) | **Excelente** | No afecta UX. |
| **200 ms – 2 s** (primera request con lazy init) | **Aceptable** | Ocurre una vez tras arranque/despertar; para app interna de gestión es razonable. |
| **3 – 5 s** (primera request pesada con lazy init) | **Aceptable con aviso interno / tolerable** | Solo primera vez. Si cae en login o primera pantalla, se nota pero no bloquea operación. |
| **10 – 30 s** (cold start normal de Render free, sin OOM) | **Tolerable** | Molesto, pero entendible en free. Se mitiga con keep-alive en horario activo. |
| **5 – 10 min** (situación actual) | **No aceptable / excesivo** | Indica problema (probable OOM/restart loop). Hay que corregirlo. |

---

## 6. Plan de implementación sugerido (por fases)

### Fase 1 — Estabilizar memoria (bajo riesgo, mayor impacto)
1. Tomar línea base en Render (memoria máxima, reinicios, tiempo de respuesta al despertar).
2. Aplicar **A + B + C + F**.
3. Redeploy.
4. Verificar en Render Metrics/Logs por 24–48 h que no haya OOM.

**Criterio de éxito:** sin reinicios por memoria; cold start consistente (sin 5–10 min).

### Fase 2 — Mitigar sleep (solo si Fase 1 estable)
1. Configurar ping a `/api/v1/actuator/health` cada 10–14 min en horario activo.
2. Confirmar que no sube memoria con el tiempo.

**Criterio de éxito:** usuarios en horario activo no encuentran el backend dormido.

### Fase 3 — Optimizar arranque (opcional)
1. Probar **D (lazy init)** en deploy.
2. Medir primer request por módulo (login, ventas, pedidos, conciliación).
3. Si alguna primera carga supera ~5 s de forma molesta, evaluar desactivar lazy init y quedarse con A/B/C/E.

**Criterio de éxito:** arranque menor y primera interacción <= 2–3 s en la mayoría de módulos.

### Fase 4 — Solo si sigue fallando
1. Ejecutar **H** (revisar fugas/picos reales con logs/métricas).
2. Revisar si TiDB o Backblaze agregan latencia en cold start (conexión inicial/TLS).

---

## 7. Rollback (seguro)
- Todos los cambios propuestos son de **configuración/Dockerfile/env** (reversibles en un redeploy).
- Guardar valores actuales antes de cambiar.
- Si aparece `Java heap space` tras bajar RAM: subir `MaxRAMPercentage` gradualmente (ej. 50% -> 60%) o ajustar `-Xmx`.

---

## 8. Recomendación final (para ICONS)

**Implementar primero (sí o sí):** A + B + C + F + G.  
**Implementar después:** E (ping en horario activo), una vez estable la memoria.  
**Probar con cuidado:** D (lazy init) — útil, pero validar la primera carga.

Esto no elimina la limitación estructural del free tier (sleep), pero sí debería eliminar el problema grave (OOM / 5–10 min) y dejar el sistema en un estado **aceptable para uso interno**.
