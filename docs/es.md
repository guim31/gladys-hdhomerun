# HDHomeRun

Los sintonizadores de TV en red [HDHomeRun](https://www.silicondust.com) de
SiliconDust reciben la TV (TDT DVB-T/T2, cable DVB-C, ATSC, ATSC 3.0) y la
transmiten por su red a las aplicaciones de TV, Plex, Emby, Jellyfin, Kodi o
Channels. Esta integración lleva sus dispositivos a Gladys: qué
sintonizadores están en uso, el canal que reproduce cada uno y para qué
aparato, la señal, la lista de canales, una actualización del firmware
disponible, y escenas que reaccionan a un sintonizador que empieza o al último
sintonizador libre ocupado.

Desarrollada sin el hardware: sus comentarios son bienvenidos en
[las issues](https://github.com/guim31/gladys-hdhomerun/issues). Se ha probado
contra un dispositivo simulado conforme a la documentación de SiliconDust (un
modelo ATSC con 2 sintonizadores y un modelo DVB-T con 4), en un contenedor con las
restricciones del entorno aislado de Gladys, sin un Gladys real.

## Lo que necesita

- Gladys Assistant 5.2.0 o posterior.
- Un HDHomeRun de 4.ª generación o posterior (CONNECT, EXTEND, PRIME, FLEX,
  CONNECT 4K, SERVIO, SCRIBE…), con un firmware de 2018 o posterior. Los
  modelos antiguos (HDHR3 y anteriores) no tienen API HTTP y no son
  compatibles.
- El dispositivo y Gladys en la misma red local. Nada sale a internet: la
  integración lee la API local del dispositivo (puerto 80), sin cuenta.

## Primeros pasos

### 1. Instalar la integración

En Gladys, **Integraciones → Instalar desde GitHub**, y luego la dirección
`https://github.com/guim31/gladys-hdhomerun`. La pantalla de instalación
muestra el permiso de detección (puerto UDP 65001): Gladys difunde la
solicitud HDHomeRun en su red para la integración.

### 2. Configurar

- **Detección automática**: activada por defecto, los dispositivos se
  encuentran solos.
- **Direcciones (opcional)**: la dirección IP de cada dispositivo, separadas
  por comas, si la detección no lo encuentra (otra subred, una VLAN). Dé al
  dispositivo una dirección fija en su router para mayor seguridad.
- **Intervalo de actualización**: 10 segundos, 30 segundos (por defecto) o 1
  minuto.
- **Permitir búsquedas de canales**: desactivado por defecto. Una búsqueda
  corta la TV en todos los sintonizadores durante unos minutos.
- **Idioma de los nombres**: el idioma de los nombres de las funciones
  (fijados al añadir el dispositivo) y de los resultados de escena.

El botón **Buscar los dispositivos** lanza una detección e indica lo que hace
cada dispositivo.

### 3. Añadir los dispositivos

En la pestaña **Descubrir** aparecen cada dispositivo y cada uno de sus
sintonizadores. Añada los que desee.

## Los dispositivos

Cada dispositivo:

| Función                  | Valor                                |
| ------------------------ | ------------------------------------ |
| Accesible                | el dispositivo responde              |
| Sintonizadores en uso    | sintonizadores ocupados ahora        |
| Sintonizadores           | sintonizadores del dispositivo       |
| Canales                  | canales de la lista                  |
| Actualización disponible | SiliconDust ofrece un nuevo firmware |
| Firmware                 | versión del firmware                 |

Cada sintonizador:

| Función                 | Valor                                                 |
| ----------------------- | ----------------------------------------------------- |
| En uso                  | el sintonizador reproduce un canal                    |
| Canal                   | número y nombre, `—` si está libre                    |
| Cliente                 | dirección del aparato que mira, `—` si está libre     |
| Intensidad de la señal  | en porcentaje, 0 si está libre                        |
| Calidad de la señal     | en porcentaje (relación señal/ruido), 0 si está libre |
| Calidad de los símbolos | en porcentaje (errores corregidos), 0 si está libre   |

Los dispositivos conservan su historial cuando el aparato cambia de dirección:
están ligados a su DeviceID, impreso debajo del aparato.

## Panel

El widget **Sintonizadores HDHomeRun** muestra un dispositivo (su nombre en
Gladys), los sintonizadores en uso y los canales, y luego una fila por
sintonizador: libre, o el canal, el cliente y la señal. Dos ajustes ocultan
los mosaicos y la señal. Durante una búsqueda de canales, el progreso sustituye
al resumen.

## Escenas

### Disparadores

- **Un sintonizador empieza a reproducir**: un sintonizador libre empieza a
  reproducir un canal. Filtro: el dispositivo (elija el dispositivo, no un sintonizador). Información transmitida: el
  dispositivo, el número del sintonizador, el canal, la dirección del cliente.
- **Todos los sintonizadores en uso**: el último sintonizador libre de un
  dispositivo se ocupa. No es posible otra grabación ni otra TV hasta que se
  libere uno.
- **Una búsqueda de canales termina**: con el número de canales encontrados.

### Acciones

- **Sintonizadores en uso**: sintonizadores en uso, libres, los canales
  reproducidos y una frase lista («1 de 2 sintonizadores en uso, 2 La 2»).
- **Enlace de flujo de un canal**: el enlace HTTP de un canal (su número, como
  `2`, o su nombre), para un reproductor o un mensaje. Los canales cifrados
  (DRM) no tienen enlace.
- **Iniciar una búsqueda de canales**: solo si la opción **Permitir búsquedas
  de canales** está activada.

El campo **HDHomeRun** de las acciones puede quedar vacío si tiene un solo
dispositivo.

### Ideas de escenas

- **Todos los sintonizadores en uso** → una notificación: «la grabación de las
  21 h fallará, el HDHomeRun está lleno».
- **Un sintonizador empieza a reproducir** con el cliente de la TV de los
  niños, después de las 21 h → un mensaje a los padres.
- Tras un cambio de emisor, el día 1 del mes a las 4 h: **Sintonizadores en
  uso**, y luego **Iniciar una búsqueda de canales** si ningún sintonizador
  está en uso.

## Solución de problemas

- **Ningún HDHomeRun encontrado**: compruebe que el dispositivo y Gladys están
  en la misma red, e introduzca su dirección (visible en la aplicación
  HDHomeRun o en su router). El botón **Buscar los dispositivos** indica qué
  dirección responde.
- **No hay ningún HDHomeRun en esta dirección (o es un modelo antiguo)**: la
  dirección responde, pero no como un HDHomeRun de 4.ª generación o posterior.
- **Sintonizadores desconocidos: actualice el firmware**: el dispositivo no
  tiene `status.json`; la actualización del firmware (en la aplicación
  HDHomeRun) lo añade.
- **El dispositivo rechaza una búsqueda**: una grabación o un DVR ocupa los
  sintonizadores, o la fuente no está configurada: lance la búsqueda una vez en
  la aplicación HDHomeRun.

## Límites

- Ningún control de la TV: la integración lee los dispositivos y lanza
  búsquedas, no sintoniza canales ni graba (use HDHomeRun DVR, Plex o
  Channels).
- El cliente es una dirección IP, el dispositivo no conoce el nombre del
  aparato.
- La señal de un sintonizador libre no se mide: se publica 0.
- Mientras un dispositivo no responde, sus sintonizadores conservan sus últimos
  valores (su indicador muestra «inaccesible»).
- Una detección cada 5 minutos como máximo mientras falte un dispositivo, y al
  pulsar **Buscar** en la pestaña Descubrir.

Sin relación con SiliconDust. HDHomeRun es una marca de SiliconDust USA Inc.
