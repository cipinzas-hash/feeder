# Prueba de lectura de TCGmatch
Fecha: 2026-12-20T17:41:17.814Z


## https://tcgmatch.cl/robots.txt
- estado 200; 717 caracteres; servidor: Vercel; cf-ray: no; tipo: text/plain; charset=utf-8
```
# Storebot-Google es el robot con que Google Merchant Center verifica la tienda
# (incluye el flujo de compra /checkout). Necesita ver todo o reporta
# "inicio de sesión obligatorio" y suspende el catálogo en Shopping.
# Va antes de la regla general: cada bot sigue solo el grupo más específico
# que le aplica, así que este grupo anula el bloqueo de /checkout para ESE bot.
User-agent: Storebot-Google
Disallow:

User-agent: *
Allow: /
Disallow: /api/
Disallow: /checkout
Disallow: /admin
Disallow: /mi-cuenta
Disallow: /auth
Disallow: /oauth
Disallow: /pagos
Disallow: /resumen
Disallow: /ventas
Disallow: /vender
Disallow: /publicar
Disallow: /suscripcion
Disallow: /beta

Sitemap: https://tcgmatch.cl/sitemap.xml

```

## https://tcgmatch.cl/cartas/pokemon/pokemon-go
- estado 200; 87821 caracteres; servidor: Vercel; cf-ray: no; tipo: text/html; charset=utf-8
- apariciones de «Market:» 30; de «desde» 30; JSON-LD: true; __NEXT_DATA__: true; <title>: undefined
Fragmento alrededor del primer «Market:»:
```
class="relative flex h-4 w-full items-center overflow-x-hidden mask-radial-[100%_100%] mask-radial-from-75% mask-radial-at-left"><h3 class="whitespace-nowrap text-xs font-bold text-black">Pokemon GO Booster Pack</h3></div><div class="flex h-4"><div class="flex flex-row gap-1 overflow-x-hidden mask-radial-[100%_100%] mask-radial-from-90% mask-radial-at-left"><span class="whitespace-nowrap text-xs text-gray-500">Pokemon GO</span></div></div><div class="mt-1 flex h-5 items-center whitespace-nowrap text-sm"><p>3<!-- --> desde</p></div><div class="flex h-8 items-center"><p class="text-2xl font-semibold">$<!-- -->6.990</p></div><div class="flex min-h-6 items-center"><p class="text-sm font-medium">Market:<!-- --> <span class="font-medium text-primary-700">$<!-- -->11.900</span></p></div><div class="flex gap-1"></div></div></a><a href="/producto/catalogo/34662" class="group relative rounded-xl overflow-hidden cursor-pointer flex flex-col h-full"><div class="relative aspect-[5/7] w-full overflo
```
- direcciones tipo API en el HTML: https://api.apitcg.com/api/set-logos/pokemon-pokemon-go.webp?v=467151a838a2
- ejemplos de enlaces: /cartas , /cartas/busqueda/type=graded , /cartas/descuentos , /cartas/pokemon , /cartas/busqueda/set=pokemon-pokemon-go&amp;type=sealed , /producto/catalogo/34698 , /producto/catalogo/34662 , /producto/catalogo/34668
- referencias a paginación: 0

## https://tcgmatch.cl/cartas/pokemon/prize-pack-series-cards
- estado 200; 91141 caracteres; servidor: Vercel; cf-ray: no; tipo: text/html; charset=utf-8
- apariciones de «Market:» 30; de «desde» 25; JSON-LD: true; __NEXT_DATA__: true; <title>: undefined
Fragmento alrededor del primer «Market:»:
```
-full items-center overflow-x-hidden mask-radial-[100%_100%] mask-radial-from-75% mask-radial-at-left"><h3 class="whitespace-nowrap text-xs font-bold text-black">Play! Pokemon Prize Pack Series Nine</h3></div><div class="flex h-4"><div class="flex flex-row gap-1 overflow-x-hidden mask-radial-[100%_100%] mask-radial-from-90% mask-radial-at-left"><span class="whitespace-nowrap text-xs text-gray-500">Prize Pack Series Cards</span></div></div><div class="mt-1 flex h-5 items-center whitespace-nowrap text-sm"><p>7<!-- --> desde</p></div><div class="flex h-8 items-center"><p class="text-2xl font-semibold">$<!-- -->2.050</p></div><div class="flex min-h-6 items-center"><p class="text-sm font-medium">Market:<!-- --> <span class="font-medium text-primary-700">$<!-- -->3.250</span></p></div><div class="flex gap-1"></div></div></a><a href="/producto/catalogo/33535" class="group relative rounded-xl overflow-hidden cursor-pointer flex flex-col h-full"><div class="relative aspect-[5/7] w-full overflow
```
- direcciones tipo API en el HTML: https://api.apitcg.com/api/set-logos/pokemon-prize-pack-series-cards.webp?v=3ff394d27e12
- ejemplos de enlaces: /cartas , /cartas/busqueda/type=graded , /cartas/descuentos , /cartas/pokemon , /cartas/busqueda/set=pokemon-prize-pack-series-cards&amp;type=sealed , /producto/catalogo/267809 , /producto/catalogo/33535 , /producto/catalogo/33536
- referencias a paginación: 0
