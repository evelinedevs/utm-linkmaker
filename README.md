# UTM-linkmaker

Deel je dezelfde pagina op Facebook, in je nieuwsbrief en op een flyer? Met deze tool zet je een bron, medium en campagne achter elke link. In de statistieken van je site zie je dan via welke link iemand kwam.

Voor de meest gebruikte kanalen zijn er knoppen die bron en medium invullen. De tool zet alles in kleine letters, zonder spaties of accenten, en maakt een QR-code die je als PNG of SVG bewaart.

Alles gebeurt in je browser: wat je invult of kiest, blijft op je eigen toestel. De pagina gebruikt geen cookies en haalt niets op bij andere servers.

**[Open de tool](https://evelinedevs.github.io/utm-linkmaker/)**

![UTM-linkmaker](screenshot.png)

## Hoe het gebouwd is

Gewone HTML, CSS en JavaScript, zonder bibliotheken en zonder bouwstap. `assets/js/qr.js` maakt de QR-code zelf, volgens de norm ISO/IEC 18004 met foutcorrectie van ongeveer 15%. De werkwijze volgt het voorbeeld van [Project Nayuki](https://www.nayuki.io/page/qr-code-generator-library).

Wil je de tool op je eigen computer bekijken? Start een eenvoudige webserver in deze map, bv. `python3 -m http.server`, en open `http://localhost:8000`. Rechtstreeks openen als bestand werkt niet, omdat de browser dan geen JavaScript-modules laadt.

## Licentie

De code valt onder de [MIT-licentie](LICENSE). Het lettertype Poppins valt onder de [SIL Open Font License 1.1](assets/fonts/poppins/OFL.txt). Het logo onderaan de pagina valt niet onder de licentie.

Zie je een fout, of werkt iets niet zoals je verwacht? Open dan een issue.
