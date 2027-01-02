# Informes de entrenamiento · cómo activar y cómo volver atrás

**No se ha aplicado nada.** Estos pasos son para cuando Ur lo autorice.

1. **Orden.** Primero la migración del PR 203 (`2027-01-01-athlete-experience.sql`). Los informes leen la reflexión
   (piernas, plan seguido, repeticiones) sin la nota privada.
2. **Verificación previa (solo lectura).** Ejecuta `2027-01-02-training-reports.precheck.sql` en el editor SQL de
   Supabase. Todo debe salir como «correcto» o «si». Si alguna tabla «YA EXISTE», para y revisa.
3. **Aplicar.** Ejecuta `2027-01-02-training-reports.sql`. Crea cuatro tablas nuevas y no toca ninguna existente.
4. **Activar en modo borrador.** En Render: `RUNFLOW_REPORTS=draft` y reiniciar. El entrenador ve la bandeja en
   «Para revisar»; el atleta no ve nada; no se publica nada.
5. **Publicación individual (piloto).** `RUNFLOW_REPORTS=on`, `RUNFLOW_REPORTS_PUBLISH=on` y
   `RUNFLOW_REPORTS_PILOT=<id o correo del atleta>`. Solo esos atletas pueden recibir informes publicados y un único
   aviso dentro de la app. Sin correo, WhatsApp ni notificaciones externas.
6. **Apagar al momento.** `RUNFLOW_REPORTS=off` y reiniciar. La app anterior sigue igual; informes, revisiones y
   referencias se conservan en la base de datos.
7. **Revertir la base de datos (sin pérdida).** `RUNFLOW_REPORTS=off`, reiniciar y ejecutar
   `2027-01-02-training-reports.rollback.sql`: renombra las tablas con `_backup_20270102`. Comprueba el recuento con la
   consulta comentada del mismo archivo.
