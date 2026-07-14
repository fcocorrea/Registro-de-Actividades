# Registro de Actividades

Single Page Application local para medir y registrar el tiempo dedicado a actividades, usando cronómetro o temporizador. Sin backend: todo se persiste en el `localStorage` del navegador.

## Uso

No requiere instalación ni build. Abrí `index.html` directamente en el navegador (doble clic o `file://`).

## Funcionalidad

- **Nueva sesión**: elegí una actividad (con autocompletado de actividades previas) y el modo de medición:
  - **Cronómetro**: cuenta hacia adelante.
  - **Temporizador**: cuenta regresiva desde una duración H:M:S; al llegar a cero finaliza automáticamente.
- **Durante la sesión**: pausar, reanudar y finalizar.
- **Al finalizar**: modal para agregar un comentario opcional.
- **Historial**: tabla con todas las sesiones registradas. Cada fila es clicable y abre un modal para editar (actividad, fecha, hora de inicio, duración, comentarios) o eliminar el registro.
- **Exportar**: botón para descargar el historial completo como archivo `.json`.
- **Tema**: toggle claro/oscuro (☀️/🌙) en la esquina superior derecha; la preferencia se recuerda entre sesiones.

## Persistencia

El historial se guarda en `localStorage` bajo la clave `registro_actividades`, como un array de objetos con este esquema:

```json
{
  "id": "uuid",
  "actividad": "Nombre",
  "tipo": "cronometro | temporizador",
  "fecha": "YYYY-MM-DD",
  "hora_inicio": "HH:MM:SS",
  "duracion_total_segundos": 120,
  "comentarios": "Texto opcional"
}
```

El tema elegido se guarda en `localStorage` bajo la clave `theme` (`light` o `dark`).

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html` | Estructura de la app (pantallas, modales, tabla de historial) |
| `styles.css` | Variables CSS, tema claro/oscuro, layout |
| `app.js` | Lógica: cronómetro/temporizador, persistencia, edición, exportación |

Vanilla HTML/CSS/JS, sin frameworks ni dependencias.
