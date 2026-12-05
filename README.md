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
- Partida de cinco rondas con límite de tiempo, dos fallos permitidos y feedback
  breve por respuesta.
- Resumen con puntuación, patrón visual y opción para compartir.
- Historial de hasta 30 resultados recientes y estadísticas de racha.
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
- `src/storage/progressStorage.ts`: persistencia local del progreso.
- `src/utils/shareFormatter.ts`: texto de resultado compartible, sin spoilers.
- `src/utils/date.ts`: presentación de fechas.
- `src/services/challengeService.ts`: carga remota, caché y fallback de retos.
- `app/index.tsx`: inicio y reto del día.
- `app/play.tsx`: partida y guardado del resultado.
- `app/summary.tsx`: resultado y compartir.
- `app/history.tsx`: historial y estadísticas.
