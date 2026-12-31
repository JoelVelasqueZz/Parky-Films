/** Hasta 8 películas sugeridas: primero los gustos que la persona eligió y después, si dio permiso, sus compras */
const movies = require('./movies.repository');
const account = require('../account/account.repository');

// Una consulta que falla no deja sin recomendaciones: aporta una lista vacía
const orNothing = (request) =>
  request.catch((error) => {
    console.error('Error en recomendaciones:', error);
    return [];
  });

const favoriteGenres = (purchased) => {
  const counts = {};
  purchased.forEach(({ genero, vecesComprada }) => {
    counts[genero] = (counts[genero] || 0) + vecesComprada;
  });
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 3);
};

const basedOnPurchases = async (userId, purchased) => {
  const candidates = [
    await orNothing(movies.byGenres(favoriteGenres(purchased), userId)),
    await orNothing(movies.fromSimilarUsers(purchased.map((movie) => movie.id), userId)),
    await orNothing(movies.highRated(userId))
  ].flat();

  // Sin repetidas ni ya compradas
  const seen = new Set(purchased.map((movie) => movie.id));
  return candidates
    .filter((movie) => !seen.has(movie.id) && seen.add(movie.id))
    .sort((a, b) => (b.recommendationScore || 0) - (a.recommendationScore || 0));
};

const recommendationsFor = async (userId) => {
  // Las compras solo se miran si la persona lo permitió; si no, salen las más vistas
  const { aceptaRecomendaciones, generosFavoritos, formatoFavorito } = await account.findProfile(userId);
  const purchased = aceptaRecomendaciones ? await orNothing(movies.purchasedBy(userId)) : [];
  let suggested = purchased.length > 0 ? await basedOnPurchases(userId, purchased) : await orNothing(movies.popular());
  if (suggested.length === 0) suggested = await orNothing(movies.topRated());

  const chosen = await orNothing(movies.byPreferences(generosFavoritos, formatoFavorito));
  const seen = new Set(purchased.map((movie) => movie.id));
  return [...chosen.filter((movie) => !seen.has(movie.id)), ...suggested]
    .filter((movie, i, list) => list.findIndex(({ id }) => id === movie.id) === i)
    .slice(0, 8);
};

module.exports = { recommendationsFor };
