---
id: mazo_y_armado
type: regla
name: Mazo y armado de la expansión
copies:                # de cada carta en el mazo de 50
  plagio: 4
  espia: 1
  flash: 1
  energia: 3
  intuicion: 1
  interrupcion: 2
  inteligencia: 2
  endurecimiento: 1
  grieta: 1
  sprint: 2
  destruir: 2
  extorsion: 1
  atacar: 2
  excavar: 1
  apurarse: 2
  asaltar: 1
  cofre: 1
  agujero_negro: 1
  generador: 1
  bomba: 1
  escudo: 1
  balanza: 1
  libros: 2
  hielo: 1
  circulo_proteccion: 3
  fuego: 3
  anulador: 3
  piedra_poder: 1
  piedra_torre: 1
  piedra_minera: 1
  gema: 2
expansion: true
---

# Mazo y armado de la expansión

Se juega con las mismas reglas y el mismo FAQ que el juego base. Cambian el mazo y los anillos. (confirmado)

## Mazo

El mazo de 50 cartas reemplaza al de 40: no se mezclan. Arriba están las copias de cada carta.

- **11 cartas nuevas**, en `cartas/`.
- **Hielo hace otra cosa** que en el juego base: también está en `cartas/`.
- **Las otras 19 hacen lo mismo que en el juego base**: valen los archivos de `../cartas/`, menos su cantidad de copias. Flash (1), Energía (3) y Fuego (3) tienen una copia menos.

## Anillos

- Cada jugador recibe 2 de los 10 anillos, al azar. (confirmado)
- El efecto permanente de un anillo vale siempre. Su Ring Power, si tiene, se puede usar una sola vez por partida. (confirmado)
- Ni los efectos ni los Ring Powers se pueden anular, salvo el efecto permanente del Anillo de Negación. (FAQ, p. 4)

## Cartas con otro texto y el mismo efecto

Las cartas de la expansión están en inglés, y algunas no dicen exactamente lo mismo que las del juego base. Se juegan igual en los dos juegos:

- **Gema.** La de la expansión no aclara que no se puede copiar dos veces, pero la regla vale igual: el mismo jugador no puede plagiar dos veces la misma carta Gema consumida. Con 2 Plagios y 2 cartas Gema puede plagiar cada una una vez. (confirmado)
- **Anulador.** "Nullify any action": anula cualquier acción, también en el juego base. (confirmado)
- **Interrupción.** "Nullify any action unless any player gives you [orbe]": lo mismo, y el [orbe] lo puede pagar cualquier jugador. Si alguien lo paga, la carta se descarta sin efecto. (confirmado)
- **Bomba.** "If 2 turns have passed": son 2 turnos de quien la bajó. (confirmado)
- **Flash.** "Discard a [hechizo] card and copy its effect. Or discard a [objeto] card and copy its 'Use' effect": es jugar un hechizo a costo 0, o un objeto como si se bajara y se consumiera en el momento. (confirmado)
