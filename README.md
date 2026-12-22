# Galactic Invasion

Estrategia en tiempo real en el espacio, con movimiento 3D completo. Dos facciones (Coalición Terrana y Enjambre Xyr)
y un mapa de pruebas, **Sector Cero**. Gana quien destruye la nave nodriza rival.

```bash
npm install
npm run dev      # juego en http://localhost:5173
npm test         # simulación y equilibrio, sin navegador
npm run build    # versión final en dist/
```

El juego está pasando a **Unreal Engine 5.8**: ver [`unreal/`](unreal/README.md). Esta versión web queda como prototipo
y como referencia para comprobar las reglas.

## Código

| Archivo | Contenido |
| --- | --- |
| `src/data.js` | Estadísticas de naves, facciones y mapa. Aquí se ajusta el equilibrio |
| `src/sim.js` | Simulación: vuelo, combate, minería, construcción, visión. No depende del navegador |
| `src/ai.js` | IA rival y niveles de dificultad |
| `src/ships.js` | Modelos 3D procedurales |
| `src/space.js`, `src/fx.js`, `src/audio.js` | Escenario, efectos y sonido sintetizado |
| `src/main.js`, `src/ui.js` | Cámara, controles, renderizado e interfaz |

Los controles aparecen en el menú del juego. El menú de partida (Esc) incluye un panel de pruebas:
velocidad, niebla de guerra, IA, mineral gratis y creación de naves.
