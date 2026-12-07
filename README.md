# Reto Exprés

Base móvil con Expo Router para el reto diario del intruso. Los retos de ejemplo y
las rondas están disponibles localmente, sin conexión.

## Desarrollo

```sh
npm install
npm run start
```

`npm run typecheck` comprueba los tipos TypeScript.

## Funcionalidades

- Inicio con el reto diario, rachas y estado de finalización.
- Partida oficial de cinco rondas con límite fijo de 90 segundos, feedback breve
  y rondas especiales: selección de tres opciones y ronda relámpago con puntos extra.
- Resumen con puntuación, patrón visual, revancha de rondas falladas e invitación
  a un duelo amistoso mediante compartir y enlaces profundos.
- Práctica de retos anteriores usando la carga remota y la caché existentes; estas
  partidas no cambian la racha ni las estadísticas oficiales.
- Historial de hasta 30 resultados recientes y estadísticas de racha.
- Medallas locales por partida impecable, rapidez y racha.
- El progreso se guarda localmente y cada reto diario solo puede completarse una vez.
- `src/services/challengeService.ts` obtiene el reto remoto con timeout, cachea respuestas
  válidas y recurre a la caché o a retos empaquetados si el servidor no está disponible.

Para activar la fuente remota, configura `EXPO_PUBLIC_CHALLENGE_API_URL` en el entorno
de Expo. La URL recibe `?dateId=YYYY-MM-DD`; también puede incluir `{dateId}` en la ruta.
El servidor debe devolver el objeto JSON de reto directamente. Sin esta variable, se
usan la caché local y los retos empaquetados. La pantalla de resumen es el punto de
extensión para futuras acciones post-partida, sin acoplarlas al motor.

## Estructura

- `src/types/challenge.ts`: tipos compartidos del reto, resultados y progreso.
- `src/data/sampleChallenges.ts`: retos #041–#043 y selección determinista offline.
- `src/game/engine.ts`: evaluación, fin de partida, puntuación, racha y protección
  contra repetir un reto oficial ya registrado.
- `src/storage/progressStorage.ts`: persistencia local del progreso y las medallas.
- `src/utils/shareFormatter.ts`: texto de resultado compartible, sin spoilers.
- `src/utils/date.ts`: presentación de fechas.
- `src/services/challengeService.ts`: carga remota, caché y fallback de retos.
- `app/index.tsx`: inicio y reto del día.
- `app/play.tsx`: partida y guardado del resultado.
- `app/summary.tsx`: resultado y compartir.
- `app/history.tsx`: historial y estadísticas.
- `app/duel.tsx`: invitación por enlace y comparación manual de puntuación/tiempo.

Las mecánicas de triple selección y relámpago se aplican por defecto a las rondas
2 y 4 de los JSON actuales. En próximos retos se pueden configurar por ronda con
`mechanic: "triple"` y `correctOptionIds` (tres IDs válidos), o con
`mechanic: "lightning"`. No hace falta regenerar los JSON existentes. El duelo no
usa servidor: el enlace lleva la fecha, la puntuación y el tiempo de quien invita;
cada persona juega localmente y compara los resultados.
