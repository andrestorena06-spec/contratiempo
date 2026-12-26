# Contratiempo

Juego de palabras por equipos para 2 a 4 equipos, con un celular cada uno. Un equipo describe cinco palabras contra el reloj y los puntos se suman solos en todos los teléfonos.

## Publicar en GitHub Pages

1. Crear un repositorio público en GitHub.
2. Subir todos los archivos de esta carpeta a la raíz del repositorio (*Add file → Upload files*).
3. En *Settings → Pages*, elegir *Deploy from a branch*, rama `main`, carpeta `/ (root)`, y guardar.
4. En uno o dos minutos queda en `https://USUARIO.github.io/REPOSITORIO/`.

## Jugar

1. Un equipo abre la página y toca **Crear sala**.
2. Comparte el enlace o el código de 6 letras y números. Cada partida genera uno nuevo.
3. Los otros equipos (hasta 4 en total) tocan **Entrar a la sala** (con el enlace se entra directo), escriben el nombre y tocan **Jugar como equipo**.
4. Los compañeros también pueden entrar y elegir su equipo para ver el tiempo y el puntaje. La tarjeta la ven quien describe y los equipos contrarios.

En Chrome para Android, *Agregar a la pantalla principal* la instala como app.
El tablero para imprimir está en `tablero.pdf` y es opcional: la app también lleva las posiciones.

## Archivos

| Archivo | Contenido |
|---|---|
| `datos.js` | Palabras, para editar o agregar |
| `app.js` | Lógica del juego y sincronización |
| `index.html` | Página y estilos |
| `sw.js`, `manifest.webmanifest` | Instalación como app |
| `mqtt.min.js` | MQTT.js, licencia MIT (`mqtt.LICENSE.md`) |
| `peerjs.min.js` | PeerJS, licencia MIT (`peerjs.LICENSE`) |

En `datos.js` las palabras van separadas por `|`.

## Conexión entre celulares

GitHub Pages no tiene servidor propio, así que los celulares se comunican por servidores MQTT públicos y gratuitos (EMQX, HiveMQ, Eclipse, Mosquitto), todos a la vez. No piden cuenta, pero no garantizan disponibilidad ni privacidad: por ahí pasan los nombres de los equipos y la partida. No usar datos personales como nombre.
Para usar un servidor propio, cambiar la lista `BROKERS` en `app.js`.

Además se intenta una conexión directa entre los celulares (WebRTC, con el servidor público de PeerJS para encontrarse). Alcanza con que funcione una de las vías.

## Créditos

Iconos del tablero: game-icons.net (Lorc, Delapouite y colaboradores), modificados, CC BY 3.0.
