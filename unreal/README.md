# Galactic Invasion en Unreal Engine 5.8

Versión de PC del juego. Las reglas son las de la versión web, portadas a C++.

## Abrir el proyecto (Windows)

1. Instala Unreal Engine 5.8 desde el Epic Games Launcher.
2. Instala Visual Studio con la carga de trabajo **Desarrollo de juegos con C++**.
3. Abre `GalacticInvasion.uproject` y acepta compilar los módulos que faltan.
4. Pulsa **Play**. Si no responde al teclado, haz clic dentro de la ventana de juego.

Elige facción (1, 2) y rival (3, 4, 5), y pulsa Intro.

## Controles

| Acción | Control |
| --- | --- |
| Seleccionar | Clic, recuadro, doble clic (todas las del tipo). Mayús añade |
| Orden según el objetivo | Clic derecho |
| Mover, atacar, escoltar, detener | M, Q, G, H |
| Altura del destino | Mayús y mover el ratón tras pulsar M, Q o R |
| Formación, punto de reunión | T, R |
| Construir | Z, X, C, V, B o clic en la lista. Clic derecho cancela |
| Grupos | Ctrl o Mayús + número asigna; número selecciona |
| Cámara | WASD, arrastrar con botón derecho o central, rueda |
| Flota, nodriza, centrar, táctica, pausa | E, N, F, Espacio, P |

## Código

| Ruta | Contenido |
| --- | --- |
| `Source/GalacticInvasion/Sim/` | Reglas, IA y equilibrio (`GIData.cpp`). C++ estándar, sin Unreal |
| `GIGameMode` | Avanza la simulación a 60 pasos por segundo y crea la escena |
| `GIShipActor` | Modelo de cada nave. Aquí se sustituirán las formas básicas por mallas |
| `GIPlayerController`, `GIHUD` | Cámara, órdenes e interfaz |

La escena se crea por código, así que aún no hay mapas ni recursos en `Content/`.

## Pruebas sin Unreal

Desde la raíz del repositorio, con CMake, un compilador de C++20 y Node:

```bash
npm install
npm run test:cpp      # reglas y equilibrio
npm run test:port     # compara C++ con la versión web, nave a nave
```

Si cambias el equilibrio en `GIData.cpp`, `test:port` fallará hasta que hagas el mismo cambio en `src/data.js`.

## Estado

- [x] Reglas e IA portadas y comprobadas contra la versión web
- [x] Escena, naves provisionales, cámara, órdenes e interfaz escritas
- [ ] Compilado y probado en el editor de Unreal
- [ ] Escena de calidad final: una nodriza, un caza, un asteroide, un planeta, un disparo y una explosión
- [ ] Minimapa, avisos de ataque y sonido, que la versión web sí tiene
- [ ] Arte de las 12 naves y efectos con Niagara
