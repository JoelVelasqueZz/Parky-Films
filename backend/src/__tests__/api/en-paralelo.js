// Peticiones de a pocas a la vez: es más rápido y no agota las conexiones de la base
const enParalelo = async (tareas, a_la_vez = 8) => {
  const fallos = [];
  const cola = [...tareas];
  await Promise.all(Array.from({ length: a_la_vez }, async () => {
    while (cola.length > 0) {
      const fallo = await cola.shift()();
      if (fallo) fallos.push(fallo);
    }
  }));
  return fallos;
};

module.exports = { enParalelo };
