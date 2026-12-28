const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const google = require('./google.service');

const DE_RELLENO = 'local-disabled'; // el valor que traía la plantilla de configuración

const configurada = (clave) => {
  const valor = (process.env[clave] || '').trim();
  return Boolean(valor) && valor !== DE_RELLENO;
};

// Sin las dos claves, la app funciona igual y no ofrece entrar con Google
const googleDisponible = () => configurada('GOOGLE_CLIENT_ID') && configurada('GOOGLE_CLIENT_SECRET');

if (googleDisponible()) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID.trim(),
        clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim(),
        callbackURL: `${process.env.BACKEND_URL || 'http://localhost:3100'}/api/auth/google/callback`,
        // La respuesta de Google solo vale en el navegador que la pidió
        state: true
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const correo = profile.emails?.[0];
          const { motivo, ...cuenta } = await google.signIn({
            providerId: profile.id,
            email: correo?.value,
            verificado: correo?.verified === true || correo?.verified === 'true',
            nombre: profile.displayName,
            avatar: profile.photos?.[0]?.value
          });
          done(null, motivo ? false : { ...cuenta, googleId: profile.id }, { motivo });
        } catch (error) {
          done(error);
        }
      }
    )
  );
}

module.exports = { passport, googleDisponible };
