/**
 * PRUEBAS UNITARIAS - AuthController
 * ID de Pruebas: PU-08 a PU-13
 * Tipo: Unitarias
 * Objetivo: Verificar la lógica de autenticación y registro
 */

const authController = require('../../modules/auth/auth.controller');
const users = require('../../modules/users/users.repository');
const accounts = require('../../modules/users/users.service');
const sessions = require('../../modules/auth/sessions.service');
const points = require('../../modules/points/points.service');
const password = require('../../modules/auth/password');
const { asyncHandler, errorHandler } = require('../../shared/middleware/error-handler');

// Mocks
jest.mock('../../modules/users/users.repository');
jest.mock('../../modules/users/users.service');
jest.mock('../../modules/auth/sessions.service');
jest.mock('../../modules/points/points.service');
jest.mock('../../modules/account/account.repository');

// Igual que en la app: si el controlador falla, responde el manejador de errores
const llamar = (controlador, req, res) =>
  asyncHandler(controlador)(req, res, (error) => errorHandler(error, req, res, () => {}));

describe('AuthController - Pruebas Unitarias', () => {
  let mockReq;
  let mockRes;

  beforeEach(() => {
    mockReq = {
      body: {},
      user: null
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    jest.restoreAllMocks();
    jest.clearAllMocks();
    jest.spyOn(password, 'hashPassword').mockResolvedValue('hash-nuevo');
    jest.spyOn(password, 'verifyPassword').mockResolvedValue(true);
    points.giveWelcomePoints.mockResolvedValue({});
  });

  /**
   * ID: PU-08
   * Tipo: Unitaria
   * Objetivo: Verificar validación de campos en registro
   * Requisito: Registro debe validar todos los campos obligatorios
   */
  describe('PU-08: register - Validación de campos', () => {
    test('Debe rechazar registro sin campos obligatorios', async () => {
      mockReq.body = {};

      await llamar(authController.register, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_DATA', error: 'Todos los campos son obligatorios' })
      );
    });

    test('Debe rechazar cuando las contraseñas no coinciden', async () => {
      mockReq.body = {
        nombre: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        confirmarPassword: 'password456',
        aceptaTerminos: true,
        mayorDe15: true
      };

      await llamar(authController.register, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_DATA', error: 'Las contraseñas no coinciden' })
      );
    });

    test('Debe rechazar contraseña menor a 8 caracteres', async () => {
      mockReq.body = {
        nombre: 'Test User',
        email: 'test@example.com',
        password: '1234567',
        confirmarPassword: '1234567',
        aceptaTerminos: true,
        mayorDe15: true
      };

      await llamar(authController.register, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_DATA', error: 'La contraseña debe tener al menos 8 caracteres' })
      );
    });

    test('Debe rechazar email con formato inválido', async () => {
      mockReq.body = {
        nombre: 'Test User',
        email: 'invalidemail',
        password: 'password123',
        confirmarPassword: 'password123',
        aceptaTerminos: true,
        mayorDe15: true
      };

      await llamar(authController.register, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_DATA', error: 'Formato de email inválido' })
      );
    });
  });

  /**
   * ID: PU-09
   * Tipo: Unitaria
   * Objetivo: Verificar creación exitosa de usuario
   * Requisito: Sistema debe crear usuario y retornar token JWT
   */
  describe('PU-09: register - Creación exitosa', () => {
    test('Debe registrar usuario correctamente y generar token', async () => {
      mockReq.body = {
        nombre: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        confirmarPassword: 'password123',
        aceptaTerminos: true,
        mayorDe15: true
      };

      users.emailExists.mockResolvedValue(false);
      users.insert.mockResolvedValue({
        id: 1,
        nombre: 'Test User',
        email: 'test@example.com',
        role: 'cliente',
        avatar: 'https://ui-avatars.com/api/?name=TU&background=4CAF50&color=fff&size=128&bold=true',
        fechaRegistro: new Date()
      });
      sessions.open.mockResolvedValue('fake-jwt-token');

      await llamar(authController.register, mockReq, mockRes);

      expect(users.emailExists).toHaveBeenCalledWith('test@example.com');
      expect(users.insert).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            user: expect.any(Object),
            token: 'fake-jwt-token'
          })
        })
      );
    });

    test('Debe rechazar email ya registrado', async () => {
      mockReq.body = {
        nombre: 'Test User',
        email: 'existing@example.com',
        password: 'password123',
        confirmarPassword: 'password123',
        aceptaTerminos: true,
        mayorDe15: true
      };

      users.emailExists.mockResolvedValue(true);

      await llamar(authController.register, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(409);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'EMAIL_TAKEN', error: 'Ese correo no está disponible' })
      );
    });
  });

  /**
   * ID: PU-10
   * Tipo: Unitaria
   * Objetivo: Verificar validación de login
   * Requisito: Login debe validar email y contraseña
   */
  describe('PU-10: login - Validación', () => {
    test('Debe rechazar login sin email o password', async () => {
      mockReq.body = {};

      await llamar(authController.login, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_DATA', error: 'Email y contraseña son obligatorios' })
      );
    });

    test('Debe rechazar credenciales incorrectas - usuario no existe', async () => {
      mockReq.body = {
        email: 'nonexistent@example.com',
        password: 'password123'
      };

      users.findByEmail.mockResolvedValue(null);

      await llamar(authController.login, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_CREDENTIALS', error: 'Credenciales incorrectas' })
      );
    });

    test('Debe rechazar credenciales incorrectas - contraseña inválida', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: 'wrongpassword'
      };

      users.findByEmail.mockResolvedValue({
        id: 1,
        email: 'test@example.com',
        passwordHash: 'hashed_password'
      });
      password.verifyPassword.mockResolvedValue(false);

      await llamar(authController.login, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_CREDENTIALS', error: 'Credenciales incorrectas' })
      );
    });
  });

  /**
   * ID: PU-11
   * Tipo: Unitaria
   * Objetivo: Verificar login exitoso
   * Requisito: Login debe generar token JWT válido
   */
  describe('PU-11: login - Login exitoso', () => {
    test('Debe iniciar sesión correctamente con credenciales válidas', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: 'password123'
      };

      const mockUser = {
        id: 1,
        nombre: 'Test User',
        email: 'test@example.com',
        role: 'cliente',
        avatar: 'avatar-url',
        passwordHash: 'hashed_password',
        fechaRegistro: new Date()
      };

      users.findByEmail.mockResolvedValue(mockUser);
      password.verifyPassword.mockResolvedValue(true);
      sessions.open.mockResolvedValue('fake-jwt-token');

      await llamar(authController.login, mockReq, mockRes);

      expect(users.findByEmail).toHaveBeenCalledWith('test@example.com');
      expect(password.verifyPassword).toHaveBeenCalledWith('password123', 'hashed_password');
      expect(sessions.open).toHaveBeenCalledWith(1, { remember: false, passwordHash: 'hashed_password' });
      expect(mockRes.json).toHaveBeenCalledWith({
        data: {
          user: {
            id: 1,
            nombre: 'Test User',
            email: 'test@example.com',
            role: 'cliente',
            avatar: 'avatar-url',
            fechaRegistro: mockUser.fechaRegistro,
            oauthProvider: null,
            tienePassword: true
          },
          token: 'fake-jwt-token'
        }
      });
    });
  });

  /**
   * ID: PU-12
   * Tipo: Unitaria
   * Objetivo: Verificar cambio de contraseña
   * Requisito: Usuario debe poder cambiar contraseña con validaciones
   */
  describe('PU-12: changePassword - Validaciones', () => {
    beforeEach(() => {
      mockReq.user = {
        id: 1,
        email: 'test@example.com'
      };
      mockReq.sesionId = 'sesion-actual';
    });

    test('Debe rechazar si faltan campos', async () => {
      mockReq.body = {};

      await llamar(authController.changePassword, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_DATA', error: 'Todos los campos son obligatorios' })
      );
    });

    test('Debe rechazar si nuevas contraseñas no coinciden', async () => {
      mockReq.body = {
        currentPassword: 'oldpass',
        newPassword: 'newpass123',
        confirmNewPassword: 'differentpass'
      };

      await llamar(authController.changePassword, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_DATA', error: 'Las nuevas contraseñas no coinciden' })
      );
    });

    test('Debe rechazar nueva contraseña < 8 caracteres', async () => {
      mockReq.body = {
        currentPassword: 'oldpass',
        newPassword: '1234567',
        confirmNewPassword: '1234567'
      };

      await llamar(authController.changePassword, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INVALID_DATA', error: 'La contraseña debe tener al menos 8 caracteres' })
      );
    });

    test('Debe rechazar si contraseña actual es incorrecta', async () => {
      mockReq.body = {
        currentPassword: 'wrongpass',
        newPassword: 'newpass123',
        confirmNewPassword: 'newpass123'
      };

      users.findByEmail.mockResolvedValue({
        id: 1,
        email: 'test@example.com',
        passwordHash: 'hashed'
      });
      password.verifyPassword.mockResolvedValue(false);

      await llamar(authController.changePassword, mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'WRONG_PASSWORD', error: 'Contraseña actual incorrecta' })
      );
    });

    test('Debe cambiar contraseña exitosamente', async () => {
      mockReq.body = {
        currentPassword: 'oldpass',
        newPassword: 'newpass123',
        confirmNewPassword: 'newpass123'
      };

      users.findByEmail.mockResolvedValue({
        id: 1,
        email: 'test@example.com',
        passwordHash: 'hashed'
      });
      password.verifyPassword.mockResolvedValue(true);
      accounts.replacePassword.mockResolvedValue(true);

      await llamar(authController.changePassword, mockReq, mockRes);

      expect(accounts.replacePassword).toHaveBeenCalledWith(1, 'newpass123', {
        previousHash: 'hashed',
        currentSession: 'sesion-actual'
      });
      expect(mockRes.json).toHaveBeenCalledWith({ data: null });
    });
  });
});
