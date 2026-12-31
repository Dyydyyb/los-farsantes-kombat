# Los Farsantes Kombat

Juego de pelea arcade retro 16-bit (HTML5 Canvas + ES Modules, sin build step) protagonizado por 13 amigos, cada uno con sus sprites, retratos, animaciones articuladas, diálogos y **ULTIs personalizadas**.

## Roster (13 luchadores)
- **El Beto** (`HUMO DENSO`)
- **Mari** (`PIERNA DE HIERRO`)
- **Mauro** (`LLUVIA DE PELOTAZOS`)
- **Pancho** (`LA CACHUNGA` — skin Boca Juniors + camioneta `CACHUNGA`!)
- **Saimon** (`SANTA FILOMENA MMA` — en cuero + botellazo final!)
- **Tito** (`SURAN Y LOGAN` — VW Suran gris + Renault Logan gris oscuro!)
- **Tossi** (`SWITCH OVERDRIVE` — rayos láser multicolores!)
- **Alelol** (`LLUVIA DE VAPES` — 3 vapes Fume Pro 30000!)
- **Ceru** (`COMBO DE BOXEO` — en cuero con guantes rojos!)
- **Valencho** (`OTRO SHOW` — micrófono RØDE, ADAM Audio y FL Studio!)
- **Nacho** (`VAMOS A VOLVER` — invocación co-op!)
- **Peru** (`SOPAPA CELESTIAL`)
- **Boffa** (`SIEMPRE MONO NUNCA SAPO`)

## Controles
- **Jugador 1**: `A`/`D` moverse · `Shift` dash · `W` saltar · `S` bloquear · `F`×3 combo · `S+F` gancho · `S+G` barrida · `H` **ULTI**
- **Jugador 2**: `←`/`→` moverse · `Shift` dash · `↑` saltar · `↓` bloquear · `J`×3 combo · `↓+J` gancho · `↓+K` barrida · `L` **ULTI**
- **Pausa**: `ESC` o `P`
- **Escenario** (en selección): `Q` / `E`

## Correr local
```bash
python -m http.server 8787
```
Abrí `http://localhost:8787`.

## Deploy en Vercel
Es un sitio estático puro (sin build command ni output directory especial). Incluye `vercel.json`.
1. Importá el repositorio en [vercel.com/new](https://vercel.com/new).
2. Framework Preset: **Other**.
3. Click en **Deploy**.
