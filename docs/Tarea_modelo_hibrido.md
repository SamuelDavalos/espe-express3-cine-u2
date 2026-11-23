# Unidad 2 · Modelo híbrido PostgreSQL y MongoDB

## Caso 4 · Cine

### Workload

**Casos de uso.** Un visitante busca películas y consulta sus reseñas. Una persona autenticada compra un asiento para una función, consulta sus entradas, publica una reseña o cancela una compra. El personal mantiene el catálogo con el JWT existente.

**Datos principales.** Título, reparto, clasificación y duración de la película. Sala, fecha con zona horaria, asiento y comprador de la entrada. Puntuación, comentario y fecha de función en la reseña.

**Suposiciones.** Una función se identifica por sala e instante. Mientras haya entradas activas, esa función corresponde a una película. Se vende un asiento por función y se admite una reseña por entrada. Cancelar libera el asiento, conserva el historial de la entrada y desvincula la película en PostgreSQL. La reseña publicada se conserva hasta que se retire la película. Las frecuencias ilustran un cine mediano.

**Operaciones.**

| Actor | Operación | Tipo | Frecuencia estimada | Datos |
|---|---|---|---|---|
| Visitante | Buscar en cartelera | Lectura | 2.000/día | Título, clasificación, duración |
| Visitante | Abrir ficha | Lectura | 1.000/día | Película y reparto |
| Visitante | Consultar reseñas y promedio | Lectura | 300/día | Reseñas y puntuaciones |
| Cliente | Comprar asiento | Escritura | 150/día | Usuario, película, sala, función, asiento |
| Cliente | Consultar sus entradas | Lectura | 200/día | Entradas y películas asociadas |
| Cliente | Publicar reseña | Escritura | 25/día | Entrada, usuario, película, puntuación |
| Cliente | Cancelar entrada | Escritura | 5/día | Entrada, asiento activo |
| Personal | Actualizar cartelera | Escritura | 3/día | Título, reparto, clasificación y duración |

**Entidades.** User, CinemaTicket, Movie y MovieReview. La función queda representada por sala y fecha en la entrada. El conjunto de asientos activos determina la ocupación.

### Decisión por entidad

| Entidad y base | ¿Requiere transacciones? | ¿Necesita claves foráneas? | ¿Tiene forma variable? | ¿Cómo crece? | ¿Qué predomina? |
|---|---|---|---|---|---|
| User · PostgreSQL | El correo único protege altas simultáneas | Es padre de las entradas | Campos estables | Una fila por cuenta | Lecturas por login y compras |
| CinemaTicket · PostgreSQL | Sí, la restricción única protege el asiento | FK a User y referencia de aplicación a Movie | Campos estables | Una fila por venta, incluidas las canceladas | Escrituras de compra y lecturas del historial |
| Movie · MongoDB | Las ediciones afectan un documento | La aplicación protege su referencia desde la entrada | Varía el tamaño del reparto | Un documento por película | Muchas lecturas de cartelera |
| MovieReview · MongoDB | La escritura de una reseña usa un documento y un índice único | ObjectId a Movie y referencias numéricas verificadas por la aplicación | Comentario opcional | Puede acumular muchas reseñas por película | Lectura en fichas y escritura por entrada |

### Embebido y referencias

| Datos | ¿Cómo se leen? | ¿Cómo se escriben? | ¿Juntos o por partes? |
|---|---|---|---|
| Reparto embebido | La ficha lee el reparto con la película | Se edita desde el catálogo | Juntos, el arreglo tiene crecimiento acotado por la producción |
| Reseñas referenciadas | Se consultan por película y se agregan puntuaciones | Cada comprador escribe su propia reseña | Por partes, el número de reseñas acumula actividad histórica |

### ER híbrido

```mermaid
flowchart LR
  subgraph PG[PostgreSQL]
    U["User · id"]
    T["CinemaTicket · id, userId, movieId?, sala, funcionAt, asiento, asientoActivo?"]
    U -->|1:N| T
  end
  subgraph MDB[MongoDB]
    M["Movie · _id, titulo, reparto[], clasificacion, duracionMin"]
    R["MovieReview · _id, movieId, ticketId, userId, funcionAt, puntuacion"]
    M -->|1:N| R
  end
  T -.->|movieId| M
  R -.->|ticketId| T
  R -.->|userId| U
```

| Referencia | Almacenamiento | Quién verifica | Cómo se une |
|---|---|---|---|
| Entrada → usuario | Entero obligatorio | FK en PostgreSQL, ID desde JWT | Relación Prisma |
| Entrada → película | String nullable con el ObjectId en hex | Servicio valida formato y Movie.exists antes de comprar | Búsqueda Mongo con $in y Map |
| Reseña → película | ObjectId | Servicio verifica la película de la entrada | populate |
| Reseña → entrada | Number único | Servicio consulta Prisma y verifica propietario | Consulta Prisma por id |
| Reseña → usuario | Number | JWT y FK de la entrada validada | Consulta Prisma por id si se necesita el perfil |

**Dato copiado.** La reseña guarda el instante de la función desde la entrada. Sirve para mostrar la función reseñada sin consultar PostgreSQL cada vez. Consume almacenamiento y representa el instante registrado al publicar. La API de cine trata la fecha de la compra como inmutable.

### Operaciones concurrentes y fallos

El índice único de sala, fecha y asiento activo impide una segunda venta. Los asientos cancelados quedan como NULL y se pueden vender otra vez. Un bloqueo de PostgreSQL por sala y fecha impide programar dos películas distintas en el mismo instante con ventas activas. Otro bloqueo por película coordina la compra, la reseña, la cancelación y el retiro entre instancias de la aplicación.

Si Mongo falla al verificar una compra, se revierte la transacción de PostgreSQL. Si PostgreSQL falla antes de verificar la entrada, no se escribe la reseña. Si la reseña ya se escribió y la respuesta se pierde, puede aparecer un 409 al reintentar porque el índice único conserva la primera escritura. Las dos bases conservan confirmaciones independientes.

El retiro rechaza las películas con entradas activas. Después elimina las reseñas y la película, en ese orden. Si la segunda eliminación falla, la película puede quedar visible sin sus reseñas. Reintentar completa el retiro y la secuencia evita reseñas huérfanas por un fallo parcial. El historial cancelado puede eliminarse por su propietario cuando la reseña ya se haya retirado.

## Ejecución local

1. Conserva tu `.env` si ya apunta al entorno local. Para un entorno nuevo, copia `.env.example` a `.env` y configura credenciales de desarrollo y JWT.
2. Ejecuta `docker compose up -d --wait`, `npm run db:generate`, `npx prisma migrate deploy` y `npm start`.
3. Importa la colección de `postman/`. Usa `http://localhost:3005` en `cineBaseUrl` o el puerto de tu `.env`. Ejecuta todas las solicitudes en orden. Se crean dos cuentas locales de prueba reutilizables y se limpian la película, su reseña y la entrada al final.
4. Para evidencias de Compass y pgAdmin, ejecuta hasta «Borrado protegido» y captura `movies`, `moviereviews` y sus índices, y la columna `CinemaTicket.movieId`. Continúa desde la cancelación para limpiar los datos. Captura también el resumen del Runner con las aserciones.
5. En el video, explica la fila «Comprar asiento», muestra el recorrido de `POST /api/cine/resenas` desde la ruta hasta Prisma y Mongoose, y usa los escenarios de fallo descritos arriba. Graba tu cara y voz y mantén la duración dentro de cinco minutos.

### Contrato de la API

| Método y ruta bajo /api/cine | JWT | Resultado |
|---|---|---|
| GET /peliculas | No | Catálogo ordenado por título, acepta q y fields |
| POST /peliculas | Sí | Película creada (201) |
| GET /peliculas/:id | No | Ficha (200) |
| PUT /peliculas/:id | Sí | Película actualizada y revalidada (200) |
| DELETE /peliculas/:id | Sí | Retiro (204) o conflicto por entradas activas (409) |
| POST /entradas | Sí | Compra (201) o conflicto por asiento vendido (409) |
| GET /entradas | Sí | Entradas propias con la película asociada |
| DELETE /entradas/:id | Sí | Cancelación y liberación del asiento (204) |
| DELETE /entradas/:id/historial | Sí | Elimina una entrada propia cancelada sin reseña (204) |
| POST /resenas | Sí | Reseña (201), entrada inexistente (404), ajena (403) o duplicada (409) |
| GET /peliculas/:id/resenas | No | Reseñas recientes, promedio y conteo |

### Evidencia automatizada y entrega individual

- `postman-cli-resumen.txt` contiene el resumen de dos iteraciones consecutivas contra la API y ambas bases locales. El total es de 76 aserciones, con cero fallos. En una instalación sin las dos cuentas de prueba aparecen dos aserciones adicionales por su creación.
- `verificacion-bases-locales.json` registra una entrada real con su ObjectId, los índices de las dos bases y una prueba de concurrencia. Dos compras simultáneas obtuvieron 201 y 409. Después de cancelar, el asiento se vendió de nuevo. Al retirar la película quedaron cero reseñas asociadas.
- La colección de entrega es `TareaU2_Davalos.postman_collection.json`. Agrega las capturas del Runner, Compass y pgAdmin según la consigna. Usa PostgreSQL en localhost:5435 y MongoDB en 127.0.0.1:27019.
- Sube la versión final a tu repositorio personal. Etiqueta el commit de entrega con `u2-tarea` y publica la etiqueta en el remoto personal. Entrega ese enlace y el del video no listado.

### Guion para la sustentación

| Tiempo | Mostrar y explicar |
|---|---|
| 0:00–0:45 | Fila «Comprar asiento» del workload. Explica cómo la restricción única evita duplicar un asiento cuando dos clientes compran a la vez. |
| 0:45–2:45 | Ruta protegida de reseñas, JWT, búsqueda de la entrada en Prisma, verificación de propietario y escritura con Mongoose. En Postman, compara una reseña ajena que devuelve 403 con la reseña del titular que devuelve 201. Muestra qué fecha proviene de PostgreSQL. |
| 2:45–4:15 | Explica qué ocurre cuando falla Mongo antes de la compra, PostgreSQL antes de la reseña o la eliminación de la película después de eliminar las reseñas. Muestra el retiro protegido y el resultado de la cascada. |
| 4:15–4:45 | Presenta el resumen de Postman y la columna movieId de la entrada de prueba. |
