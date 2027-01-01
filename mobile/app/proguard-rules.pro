# El lector de QR de Google crea estas clases por su nombre al arrancar. La regla que trae la librería conserva la
# clase pero no su constructor, y R8 lo quita: la app se cierra al abrir una pantalla con lector
-keep class * implements com.google.firebase.components.ComponentRegistrar { void <init>(); }
