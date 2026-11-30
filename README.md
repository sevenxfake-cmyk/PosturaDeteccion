# ErgoVision AI — Laboratorio 7
Monitor educativo de ergonomía con Teachable Machine Pose, PoseNet y TensorFlow.js. Cámara y esqueleto en tiempo real, semáforo de tres estados, umbral 80 %, alertas tras 3 segundos continuos, síntesis de voz, contador e historial.

## Ejecutar
1. Entrena un Pose Project con las clases exactas Postura Correcta, Mala Postura y Ausente.
2. Exporta TensorFlow.js a my_pose_model/ o publica el modelo y pega el enlace en la interfaz.
3. Abre index.html con Live Server o despliega en Vercel mediante HTTPS.
4. Permite la cámara y verifica los tres estados. Mantén mala postura durante 3 segundos para comprobar contador y voz; corrige antes de repetir.

Las imágenes se procesan localmente en el navegador. El porcentaje de postura correcta estima el tiempo clasificado como correcto sobre el tiempo clasificado como presente; no mide exactitud del modelo. No es un dispositivo médico. El modelo entrenado y las pruebas con cámara están pendientes.
