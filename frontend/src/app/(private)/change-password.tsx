import { router } from "expo-router";
import { useRef, useState } from "react";
import { apiErrorMessage } from "@/api/errors";
import { AppHeader, Button, Notice, PasswordField, Screen, Section } from "@/components/ui/patient-ui";
import { changePassword } from "@/features/auth/service";
import { validatePasswordChange } from "@/features/auth/validation";

const empty = { current: "", password: "", confirmation: "" };

export default function ChangePassword() {
  const lock = useRef(false);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const update = (key: keyof typeof empty) => (value: string) => {
    setForm(previous => ({ ...previous, [key]: value }));
  };

  const submit = async () => {
    if (lock.current) return;
    const validation = validatePasswordChange(form.current, form.password, form.confirmation);
    if (validation) {
      setError(validation);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const confirmation = await changePassword(form.current, form.password, form.confirmation);
      setForm(empty);
      setMessage(confirmation);
    } catch (reason) {
      setError(apiErrorMessage(reason, "No se pudo cambiar la contraseña."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen variant="tab">
      <AppHeader title="Cambiar contraseña" onBack={() => router.back()} />
      {message ? (
        <>
          <Notice tone="success">{message}</Notice>
          <Button title="Volver al perfil" onPress={() => router.back()} />
        </>
      ) : (
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Section title="Seguridad de la cuenta" icon="shield-lock-outline">
            <PasswordField label="Contraseña actual" autoComplete="current-password" value={form.current} onChangeText={update("current")} editable={!busy} />
            <PasswordField label="Nueva contraseña" autoComplete="new-password" value={form.password} onChangeText={update("password")} editable={!busy} />
            <PasswordField label="Confirmar nueva contraseña" autoComplete="new-password" value={form.confirmation} onChangeText={update("confirmation")} editable={!busy} />
          </Section>
          <Button title="Guardar contraseña" icon="lock-check-outline" loading={busy} onPress={() => void submit()} />
        </>
      )}
    </Screen>
  );
}
