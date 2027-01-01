# Diseño de la app de Parky Films

El código toma todos estos valores de `core/designsystem`. Si algo cambia aquí, cambia allí.

## La idea: tu entrada se imprime mientras compras

El logo de Parky Films es una entrada, así que la entrada es la protagonista. Los horarios son talones, los asientos se imprimen en el talón de abajo y, al pagar, ese talón se convierte en el boleto.

El recorrido imita ir al cine:

| Lugar | Pantallas | Ambiente |
|---|---|---|
| Vestíbulo | Cartelera, snacks, puntos, perfil, historial, modo empleado | Claro, con los colores de la web. De noche, verdes oscuros |
| Sala | Asientos, resumen y pago | Oscuro, teñido con el color del póster |
| Boleto | Entrada con QR | Todo se apaga menos la entrada |

La audacia está en un solo sitio: la entrada. Lo demás va en silencio.

## Color

| Nombre | Claro | Oscuro | Uso |
|---|---|---|---|
| Fondo | `#FFFFFF` | `#05130C` | Fondo de la pantalla |
| Superficie | `#F1F4F0` | `#0E2D20` | Campos y bloques |
| Superficie alta | `#E4EAE3` | `#234234` | Barra inferior, esqueletos |
| Texto | `#10261D` | `#D4E2DB` | Texto; los títulos oscuros van en blanco |
| Texto secundario | `#56665E` | `#AAC1B5` | Datos de apoyo |
| Acento | `#0B5C3F` | `#FFD23F` | Botón principal y pestaña activa |
| Sobre acento | `#FFFFFF` | `#10261D` | Texto del botón principal |
| Peligro | `#B3261E` | `#FFB4AB` | Errores y acciones que no se deshacen |

La entrada es siempre `#FFD23F` con texto `#10261D`, en claro y en oscuro.

**Talones de horario**

| Estado | Claro | Oscuro | Se dice con texto |
|---|---|---|---|
| Normal | `#DCEFE4` / `#0B3D2A` | `#234234` / `#FFFFFF` | |
| Pocas entradas | `#FFF3C9` / `#5C4300` | `#4A3C0C` / `#FFE68F` | «Quedan 6» |
| Agotado | Contorno, sin relleno | Contorno, sin relleno | «Agotado» |

**Color de la sala.** Sale del póster: se agrupan sus píxeles en 24 matices OKLCH, se elige el que más color aporta y se pinta con luminosidad fija. Por eso el contraste no depende de la película.

- Fondo `oklch(0.235 c h)`, superficies `oklch(0.32 c h)`, con `c` entre 0,04 y 0,075.
- Los matices amarillos y oliva (68° a 140°) pasan a 158°, el verde de la marca: oscuros se ven sucios.
- Texto blanco; el secundario, `oklch(0.86 0.02 h)`.

**Contraste.** Todos los pares de texto pasan de 5:1 (AA pide 4,5:1). Ningún estado se distingue solo por el color.

## Tipografía

Una sola familia, **Archivo** (variable, licencia OFL, incluida en la app). El ancho cambia la voz:

| Papel | Ancho | Peso | Tamaño |
|---|---|---|---|
| Título de pantalla y película | 116 % | 720 | 28 a 34 sp |
| Título de sección | 112 % | 700 | 20 a 22 sp |
| Texto | 100 % | 420 | 16 sp |
| Texto de apoyo | 100 % | 450 | 14 sp |
| Hora, fila, asiento y total | 80 % | 760 | 18 a 44 sp |

- La condensada es solo para datos que se leen de un vistazo.
- Cifras de ancho fijo en precios y contador, para que no salten.
- Sin mayúsculas decorativas. Tamaños siempre en `sp`: la pantalla se reordena al 200 %.

## Espacio y forma

- Base de 4 dp: 4, 8, 12, 16, 24, 32. Margen lateral de 20 dp.
- Radios: 10 en controles, 12 en pósters, 22 en la entrada y los paneles.
- Área táctil mínima de 48 dp. En una sala ancha los asientos no llegan: «Acercar la sala» los lleva a ese tamaño, y lo elegido se repite escrito debajo.
- Muesca: medio círculo en los dos lados. Solo la llevan los talones y la entrada, porque significa «esto se corta y se entrega». También la llevan el QR para retirar en el bar, el pedido listo, el código de una recompensa y el vale de cada recompensa.
- Vale: el talón (`#E4EAE3`, igual de día y de noche) se llena de amarillo según los puntos que se tienen. Lleno, ya se puede canjear.
- Sin sombras: la profundidad la da el cambio de tono.

## Componentes

| Componente | Estados |
|---|---|
| Talón de horario | Normal, pocas entradas, agotado, presionado, foco |
| Talón de compra | Vacío («Elige tus asientos»), con asientos, con contador, trabajando |
| Asiento | Libre, VIP (borde amarillo), elegido (relleno amarillo), ocupado y fuera de uso (discontinuo, sin número) |
| Entrada | Vigente, usada (el QR se apaga), ya no vigente. Un cambio de horario se responde en la compra |
| Talón de entrada | Próxima, ya usada, con cambio de horario. Desde cinco asientos dice cuántos son. En la cartelera sale solo si el cine cambió el horario |
| Entrada en la pestaña | Con el día y la hora de la próxima, ocupa el sitio del ícono de Perfil. El nombre de la pestaña no cambia |
| Cupón de promoción | El talón dice cuánto se ahorra: amarillo si vale hoy, papel si es otro día. En la cartelera y en el bar, en fila |
| Ahorro | Fila amarilla con el nombre de la promoción y lo que ahorra; el precio anterior va tachado encima del nuevo y se lee «Antes $5.50» |
| Opción | Sin elegir (contorno), elegida (rellena con el acento) |
| Botón | Principal, secundario, de texto, de peligro; trabajando conserva su ancho |
| Campo | Normal, foco, error con texto y salto al primer error |
| Aviso | Información, atención, error; siempre con ícono y texto |
| Resultado del empleado | Pantalla completa: verde «Pueden pasar 3», ámbar «Ya se usó», rojo «No es válida», gris «Sin conexión». Cada uno con ícono, palabras y vibración propios. En el bar: verde «A preparar» y «Listo para entregar», ámbar si ya estaba en marcha o entregado |
| Corazón y estrellas | Contorno o relleno; el nombre dice qué hará el toque |
| Carga | Esqueleto con la forma de lo que llega; nunca una rueda a pantalla completa |
| Vacío | Dice qué falta y da el botón para resolverlo |

**Colores del resultado.** Son fijos, en claro y en oscuro, porque se miran un segundo y a distancia: verde `#0B5C3F`, rojo `#8C1D18` y gris `#3A4742` con texto blanco; ámbar `#FFB84D` con `#10261D`.

## Movimiento

Cuatro momentos, cada uno con un motivo:

| Momento | Duración | Qué explica |
|---|---|---|
| El póster viaja de la cartelera a la ficha | 350 ms | Es la misma película |
| Las luces bajan al entrar a la sala | 400 ms | Empieza la compra |
| El asiento se imprime en el talón | 180 ms | Quedó elegido |
| La entrada se desprende al aprobarse el pago | 600 ms | Ya es tuya |

Curva `cubic-bezier(0.2, 0.8, 0.2, 1)`. Con las animaciones apagadas en el sistema, todos son cambios directos. El pago, los errores y el QR no se animan mientras se leen.

## Voz

- Español de Ecuador, de tú, con verbos claros: «Elegir asientos», «Pagar $14.32».
- El botón conserva su nombre en todo el recorrido.
- Un error dice qué pasó y qué hacer. No se disculpa ni culpa.
- Precios con punto (`$5.50`), horas de 24 horas (`19:50`) y fechas en palabras («jueves 31 de diciembre»).
- La clasificación se explica: «Desde 12 años», no solo «12+».

## Accesibilidad

- Cada asiento se anuncia completo: «Fila C, asiento 4, VIP, $7.50, libre».
- El contador avisa a los lectores de pantalla en el minuto 5, el 2 y el 1, no cada segundo.
- El QR lleva su código escrito, y se anuncia letra por letra.
- El póster no se anuncia si su título está al lado.
- Al fallar un formulario, el foco va al primer campo con error.
