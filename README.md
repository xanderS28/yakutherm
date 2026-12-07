# YAKUTHERM con Yaku AI

## Configuración local

1. Usa Node.js 24 o posterior. El servidor no requiere instalar paquetes.
2. En [Google AI Studio](https://aistudio.google.com/api-keys), revoca la clave que compartiste en el chat y genera una nueva en un proyecto **Free Tier**, con la facturación desactivada.
3. Abre PowerShell en la carpeta del proyecto y crea tu archivo local:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

4. Escribe tu nueva clave después del signo igual y guarda el archivo:

   ```dotenv
   GEMINI_API_KEY=tu_clave_nueva
   ```

5. Inicia el servidor:

   ```powershell
   node server.mjs
   ```

6. Abre [YAKUTHERM](http://127.0.0.1:3000), entra al simulador y pulsa **AI** en la barra superior. El botón **Deshacer cambios de Yaku AI** restaura el estado anterior al último turno que modificó el simulador. Para detener el servidor, pulsa **Ctrl+C** en PowerShell.

En el modo local el servidor escucha solo en este equipo. La clave se envía a Google desde el servidor. `.env` está excluido de Git. Reinicia el servidor después de actualizarlo.

## Publicación

1. Ejecuta `npm test` con Node.js 24 o posterior. Las pruebas usan HTTP local. Para iniciar la aplicación, usa `npm start`.
2. Despliega el proyecto en un alojamiento que ejecute Node.js. Usa `npm start` como comando de inicio y configura HTTPS en el alojamiento o en su proxy inverso.
3. Configura `PUBLIC_ORIGIN` con el origen público exacto, por ejemplo `https://yakutherm.example`. El proxy debe conservar el encabezado `Host` del dominio público. Configura `BIND_ADDRESS=0.0.0.0` si la plataforma conecta a través de la red del contenedor y usa el `PORT` que asigne el alojamiento.
4. Guarda `GEMINI_API_KEY` como secreto del alojamiento y mantén la facturación desactivada en Google AI Studio. Verifica el contador con un mensaje en Yaku AI desde el dominio público. Las simulaciones y la consulta de propiedades funcionan también sin clave.

El servidor entrega una lista explícita de archivos públicos. Usa una instancia para que el límite de Yaku AI se aplique a todos los visitantes. Los contadores en memoria se reinician al reiniciar esa instancia.

## Cuota y datos

Yaku AI usa `gemini-3.5-flash-lite` con Function Calling y streaming. El contador indica las llamadas a Gemini disponibles en ese momento. Una instrucción puede usar varias llamadas para ejecutar acciones e interpretar los resultados. El servidor aplica límites de cinco llamadas en un minuto y cuarenta en 24 horas en total, con un máximo de doce en 24 horas por sesión. Los contadores se guardan en memoria y Gemini aplica además la cuota de tu proyecto. Mantén la facturación desactivada para operar exclusivamente en el nivel gratuito. [Precios oficiales](https://ai.google.dev/gemini-api/docs/pricing/) · [Facturación y cuotas](https://ai.google.dev/gemini-api/docs/billing)

Yaku AI tiene una página de conversación accesible desde el menú principal. El panel del simulador comparte la conversación activa, que queda en memoria hasta recargar la página. Si Yaku AI modifica un equipo desde su página, usa **Ver simulación configurada** para abrirlo con esos parámetros. El backend aísla turnos y límites mediante sesiones anónimas de navegador.

Google recibe los mensajes del chat, los parámetros y los resultados necesarios para responder. El nombre personalizado de YAKUTHERM queda en el navegador. Las tarjetas numéricas del chat usan los valores calculados por el simulador. Gemini interpreta esos datos en prosa. [Condiciones de Gemini API](https://ai.google.dev/gemini-api/terms)

## Equipos termodinámicos

Bomba, caldera y condensador tienen cinco casos de estudio cada uno. Los tres reutilizan las propiedades IAPWS-IF97 y los diagramas h–s, T–s y T–v de la turbina. En cada diagrama, **Zoom al proceso** enfoca los estados calculados y **Vista completa** vuelve al dominio general. [Formulación IAPWS-IF97](https://iapws.org/technical-guidance/release/IF97-Rev)

- **Bomba.** Compresión adiabática de líquido. Se resuelve la salida ideal con la entropía de entrada y la real con `h₂r = h₁ + (h₂s − h₁) / η`. El aumento de entalpía representa el trabajo consumido.
- **Caldera y condensador.** Los procesos se resuelven a presión constante. La caldera admite de 0,01 a 1000 bar, incluido calentamiento a presión supercrítica. El condensador requiere de 0,01 bar hasta por debajo de 220,64 bar. La diferencia de entalpía da el calor específico. Con caudal en kg/s, su producto da la potencia térmica en kW. La entropía del fluido por sí sola no determina la entropía generada por el intercambio térmico.

Las trayectorias reales de la bomba son ilustrativas. Sus estados de extremo se calculan con los balances indicados. Las etapas isobáricas de caldera y condensador se delimitan con los estados de líquido y vapor saturados de IF97.

## Ciclo Rankine y rendimiento de la aplicación

En **Simuladores → Ciclo Rankine** se comparan el ciclo ideal y el real, con opción de un recalentamiento intermedio. La presión alta puede llegar a 1000 bar y la baja debe ser inferior a 220,64 bar. La salida del condensador puede ser líquido saturado o subenfriado. Según el estado, se puede especificar temperatura, calidad, entalpía o entropía junto con la presión. Con caudal se calcula potencia neta. Con una potencia neta objetivo se obtiene el caudal de cada ciclo. Para la simulación de equipos se usa el intervalo de 0,01 a 800 °C.

El ciclo regenerativo admite un calentador abierto o cerrado con una extracción. En el abierto, el agua mezclada sale como líquido saturado y vuelve a bombearse hasta la presión de caldera. En el cerrado, el drenaje sale saturado y regresa al condensador por una válvula isoentálpica. La diferencia terminal es opcional y vale 0 K por defecto. Las variantes regenerativas incluyen diagramas h–s, T–s y T–v, Resumen y Estados. El caudal se refiere al vapor generado en la caldera.

Yaku AI puede evaluar estos enunciados con el motor sin cambiar la simulación abierta. **Simular este ejercicio** abre la variante y los parámetros exactos de la respuesta. El informe PDF incluye entradas, resultados, estados y diagramas.

Cada ejercicio debe corresponder a una variante disponible y aportar suficientes datos para fijar los estados. Las combinaciones de recalentamiento y regeneración, los calentadores múltiples y los problemas inversos generales quedan fuera del modelo. En **Propiedades del agua** se pueden consultar estados de alta temperatura hasta 2000 °C, con un máximo de 50 MPa por encima de 800 °C. [Dominio de IAPWS-IF97](https://iapws.org/technical-guidance/release/IF97-Rev)

## Recorrido para secundaria

En **Simuladores**, elige un equipo o el ciclo Rankine. Carga un caso de estudio, cambia un parámetro y compara los valores en **Resumen** y **Estados**. En el diagrama puedes usar la leyenda para alternar las curvas de referencia y las trayectorias, y pulsar **Iniciar** para seguir el avance del proceso.

En **Propiedades del agua**, consulta por presión o temperatura para comparar el líquido y el vapor en el punto de ebullición. Los datos provienen del motor IAPWS-IF97. Los diagramas h–s, T–s y T–v se encuentran dentro de cada simulador.

Ejecuta `node server.mjs` y abre la aplicación por HTTP para que el Web Worker calcule las series de los diagramas fuera del hilo de la interfaz. h–s se prepara en segundo plano y las otras dos vistas se calculan al pedirlas y se reutilizan durante la sesión. Al abrir directamente el HTML, la aplicación usa el cálculo local a demanda como alternativa. [Ciclo Rankine y balances de energía](https://ocw.mit.edu/ans7870/16/16.unified/thermoF03/chapter_5.htm)
