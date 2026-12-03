package com.plastyfreddy.icons.shared.mail;

import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class MailService {

    private final JavaMailSender mailSender;

    @Value("${icons.mail.from:noreply@plastyfreddy.com}")
    private String from;

    public void sendPasswordResetCode(String to, String code) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, "UTF-8");
            helper.setFrom(from);
            helper.setTo(to);
            message.setSubject("Codigo de recuperacion de contrasena - ICONS", "UTF-8");
            helper.setText(buildPasswordResetHtml(code), true);
            mailSender.send(message);
            log.info("Codigo de recuperacion enviado a {}", to);
        } catch (Exception e) {
            log.error("No se pudo enviar el correo de recuperacion a {}", to, e);
            throw new RuntimeException("No se pudo enviar el correo de recuperacion", e);
        }
    }

    private String buildPasswordResetHtml(String code) {
        return """
            <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2937;">
              <h2 style="margin:0 0 12px;color:#06b6d4;">Recuperacion de contrasena</h2>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">
                Recibimos una solicitud para restablecer tu contrasena en ICONS.
                Usa el siguiente codigo de verificacion:
              </p>
              <div style="font-size:28px;font-weight:700;letter-spacing:6px;text-align:center;padding:16px;border-radius:12px;background:#ecfeff;color:#0e7490;margin:0 0 16px;">
                %s
              </div>
              <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.5;">
                Este codigo expira en 30 minutos. Si no solicitaste este cambio, puedes ignorar este correo.
              </p>
            </div>
            """.formatted(code);
    }
}