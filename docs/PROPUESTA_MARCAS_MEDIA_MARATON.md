# Propuesta técnica: marcas estimadas de media maratón y maratón

**Solo propuesta.** No cambia ninguna regla. Las cifras y los umbrales que aparecen son ejemplos para decidir, no criterios validados. Lo que se elija lo decide el entrenador.

## Cómo está hoy (PR 203)

- Mi forma muestra siempre cuatro filas: 5K, 10K, media y maratón (`race_coverage` en `public/js/form-metrics.js`).
- **5K, 10K y media** salen del mismo VO2máx estimado (VDOT). Se calcula con carreras de **20 minutos o más**, con pulso, con pulso de reserva entre el 45 % y el 97 % y con un desnivel de hasta 25 m/km. Se usa la mediana de las últimas 6 semanas (o 90 días), y hacen falta al menos 3 carreras.
- **Maratón: no disponible.** `RULE.marathon.minLongRunMinutes` y `minLongRuns` valen `null`. La fila explica que una proyección desde carreras cortas no indica preparación y que el entrenador tiene que validar el criterio antes. Ningún atleta ve una cifra de maratón.

## 1. Maratón: cómo activarla cuando haya criterio

El código ya admite un criterio sin tocar el cálculo:

```js
marathon: { …, minLongRunMinutes: <minutos>, minLongRuns: <número> }
```

Con esos dos valores, la fila muestra la cifra solo si en la ventana hay al menos `minLongRuns` carreras de `minLongRunMinutes` minutos o más. Si no las hay, muestra «Hacen falta N tiradas de M min o más».

Lo que falta decidir (entrenador):

1. ¿Cuántos minutos tiene que durar una tirada para contar como tirada larga, y cuántas hacen falta en la ventana?
2. ¿La ventana es la misma de 6 semanas o una más larga?
3. ¿Se muestra a todos los perfiles o solo a quien tenga un objetivo de maratón?

Cuando esté decidido, el cambio es de dos números más una prueba que lo cubra. Hasta entonces sigue «no disponible».

## 2. Media maratón y principiantes que alternan andar y correr

### El problema

Una sesión de caminar y correr de 20 minutos o más cuenta como «carrera» para el VDOT, porque el filtro mira el tipo de actividad y no si se corrió seguido. Esto tiene dos efectos:

- **Velocidad:** los tramos andando bajan la velocidad media, pero el pulso tarda en bajar. El VDOT tiende a salir **más bajo** de lo real, así que las marcas salen más lentas. Es un error conservador.
- **Preparación (lo importante):** la fórmula extrapola de 5 km a 21 km. A un principiante que nunca ha corrido 30 minutos seguidos le damos una cifra de media maratón que parece decir «puedes hacerla en 2 h 50». No tenemos datos que lo respalden.

En la simulación, el perfil principiante sintético no llega a tener cifra (sus sesiones no pasan los filtros de pulso), así que la simulación no demuestra el caso. Pero basta con tres sesiones de caminar y correr de 20 minutos o más, con pulso dentro del rango, para que aparezca una media. No lo he comprobado con datos reales: no he leído datos de atletas.

### Opciones (para elegir una o ninguna)

| Opción | Qué haría | A favor | En contra |
|---|---|---|---|
| **A. Mismo criterio que el maratón** | la media solo se muestra con N tiradas de M minutos en la ventana; los valores los pone el entrenador. Sin valores, «no disponible» con el motivo | coherente con el maratón; el código ya existe | quien hoy ve la media dejaría de verla hasta que se configure |
| **B. Mostrarla con aviso** | la cifra sigue, y si la carrera continua más larga no llega a M minutos se añade: «estimación teórica desde distancias cortas; no indica que estés preparado» | no quita información | el número sigue a la vista y puede leerse igual |
| **C. Excluir las sesiones de andar y correr del VDOT** | detectar tramos andando con el ritmo o la cadencia por segundo (streams) y no usar esas sesiones | mejora también 5K y 10K | necesita streams de cada sesión (más llamadas a Intervals) y un umbral de «andando» que hay que validar; muchos principiantes se quedarían sin datos |
| **D. Según el objetivo** | la media solo para quien tenga una carrera de 21 km o más entre sus objetivos | sencillo | no resuelve la fiabilidad del número |

**Recomendación técnica:** A, con los valores que decida el entrenador, porque reutiliza el código del maratón y no inventa criterios. Si se quiere evitar que alguien deje de ver su marca, B como paso intermedio.

### Lo que necesito del entrenador para A o B

1. Minutos de carrera continua (o de tirada) que hacen fiable la media: M.
2. Cuántas sesiones así en la ventana: N.
3. Si el umbral depende del nivel del atleta o es uno para todos.

### Datos que conviene mirar antes de decidir (solo lectura, con tu permiso)

- Cuántas de las carreras usadas para el VDOT de cada atleta son de caminar y correr, por título o por la plantilla de la sesión.
- La carrera continua más larga de las últimas 6 semanas de cada atleta.
