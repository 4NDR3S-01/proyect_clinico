import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Button, Text, View } from 'react-native';

import { AuthProvider, useAuth } from '../auth-context';
import * as authService from '../service';
import * as sessionStorage from '../session-storage';
import { setUnauthorizedHandler } from '@/api/client';
import { NetworkError } from '@/api/errors';
import { registerSessionCleanup } from '../session-cleanup';

jest.mock('../service');
jest.mock('../session-storage');
jest.mock('@/api/client', () => ({
  setAccessTokenProvider: jest.fn(),
  setUnauthorizedHandler: jest.fn(),
}));

const user = {
  id: 'user-1',
  name: 'Ana Pérez',
  username: '0102030405',
  email: 'ana@example.com',
  role: 'paciente' as const,
  fotoPerfilUrl: null,
  pacienteId: 'patient-1',
  activo: true as const,
};

function Probe() {
  const auth = useAuth();
  return (
    <View>
      <Text testID="status">{auth.status}</Text>
      <Text testID="name">{auth.user?.name ?? 'sin usuario'}</Text>
      <Button title="Ingresar" onPress={() => auth.signIn('0102030405', 'password123')} />
      <Button title="Registrar" onPress={() => auth.signUp({ nombres: 'Ana', cedula: '0102030405', email: 'ana@example.com', telefono: '0999999999', direccion: 'Quito', fecha_nacimiento: '1990-01-01', password: 'password123', password_confirmation: 'password123' })} />
      <Button title="Verificar" onPress={() => auth.verifyEmail('ana@example.com', '123456')} />
      <Button title="Salir" onPress={() => auth.signOut()} />
    </View>
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (sessionStorage.loadAccessToken as jest.Mock).mockResolvedValue(null);
    (sessionStorage.saveAccessToken as jest.Mock).mockResolvedValue(undefined);
    (sessionStorage.clearAccessToken as jest.Mock).mockResolvedValue(undefined);
  });

  test('does not expose a private user until a stored token is validated', async () => {
    (sessionStorage.loadAccessToken as jest.Mock).mockResolvedValue('stored-token');
    (authService.getCurrentUser as jest.Mock).mockResolvedValue(user);

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(screen.getByTestId('status').props.children).toBe('restoring');
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('authenticated'));
    expect(screen.getByTestId('name').props.children).toBe('Ana Pérez');
  });

  test('clears an invalid stored session and becomes anonymous', async () => {
    (sessionStorage.loadAccessToken as jest.Mock).mockResolvedValue('expired-token');
    (authService.getCurrentUser as jest.Mock).mockRejectedValue(new Error('Unauthorized'));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('anonymous'));
    expect(sessionStorage.clearAccessToken).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('name').props.children).toBe('sin usuario');
  });

  test('persists a validated login and clears locally even if remote logout fails', async () => {
    (authService.login as jest.Mock).mockResolvedValue({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      user,
    });
    (authService.logoutRemote as jest.Mock).mockRejectedValue(new Error('Offline'));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('anonymous'));

    fireEvent.press(screen.getByText('Ingresar'));
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('authenticated'));
    expect(sessionStorage.saveAccessToken).toHaveBeenCalledWith('token-1');

    fireEvent.press(screen.getByText('Salir'));
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('anonymous'));
    expect(sessionStorage.clearAccessToken).toHaveBeenCalled();
  });

  test('registration stays anonymous until the code is verified', async () => {
    (authService.registerPatient as jest.Mock).mockResolvedValue({ email: 'ana@example.com', codeSent: true });
    (authService.verifyEmail as jest.Mock).mockResolvedValue({ accessToken: 'verified-token', tokenType: 'Bearer', user });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('anonymous'));

    fireEvent.press(screen.getByText('Registrar'));
    await waitFor(() => expect(authService.registerPatient).toHaveBeenCalled());
    expect(screen.getByTestId('status').props.children).toBe('anonymous');
    expect(sessionStorage.saveAccessToken).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('Verificar'));
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('authenticated'));
    expect(sessionStorage.saveAccessToken).toHaveBeenCalledWith('verified-token');
  });

  test('drops the in-memory session after a 401 even if SecureStore deletion fails', async () => {
    (authService.login as jest.Mock).mockResolvedValue({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      user,
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('anonymous'));
    fireEvent.press(screen.getByText('Ingresar'));
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('authenticated'));

    (sessionStorage.clearAccessToken as jest.Mock).mockRejectedValueOnce(new Error('SecureStore unavailable'));
    const unauthorized = (setUnauthorizedHandler as jest.Mock).mock.calls.at(-1)?.[0];

    await act(async () => {
      await expect(unauthorized()).resolves.toBeUndefined();
    });
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('anonymous'));
    expect(screen.getByTestId('name').props.children).toBe('sin usuario');
  });

  test('keeps stored credentials when restoration fails because the server is offline', async () => {
    jest.mocked(sessionStorage.loadAccessToken).mockResolvedValue('stored-token');
    jest.mocked(authService.getCurrentUser).mockRejectedValue(new NetworkError('Sin conexión.'));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(authService.getCurrentUser).toHaveBeenCalled());
    await act(async () => {});
    expect(sessionStorage.clearAccessToken).not.toHaveBeenCalled();
    expect(screen.getByTestId('name').props.children).toBe('sin usuario');
  });

  test('a login completed after logout cannot restore the previous session', async () => {
    let finish!: (value: Awaited<ReturnType<typeof authService.login>>) => void;
    jest.mocked(authService.login).mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('anonymous'));
    fireEvent.press(screen.getByText('Ingresar'));
    fireEvent.press(screen.getByText('Salir'));
    await act(async () => { finish({ accessToken: 'late', tokenType: 'Bearer', user }); });
    expect(screen.getByTestId('status').props.children).toBe('anonymous');
    expect(sessionStorage.saveAccessToken).not.toHaveBeenCalled();
  });

  test('invalid identity on restoration removes reminders and clinical files as well as the token', async () => {
    const cleanup = jest.fn();
    const unregister = registerSessionCleanup(cleanup);
    jest.mocked(sessionStorage.loadAccessToken).mockResolvedValue('inactive-user');
    jest.mocked(authService.getCurrentUser).mockRejectedValue(new Error('Esta cuenta se encuentra desactivada.'));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('anonymous'));
    expect(cleanup).toHaveBeenCalled();
    unregister();
  });
});
