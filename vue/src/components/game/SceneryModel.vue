<template>
  <g stroke="#312b2a" stroke-width="1.6">
    <g v-if="kind === 'tree'">
      <polygon points="-7,0 -7,-38 7,-38 7,0 0,4" fill="#794427" />
      <line y1="3" y2="-30" />

      <g v-for="tier in branches" :key="tier.y" :transform="`translate(0 ${tier.y}) scale(${tier.scale})`">
        <polygon points="-28,0 0,-48 28,0 0,14" fill="#17593e" />
        <polygon points="-28,0 0,-48 0,14" :fill="tier.color" />
      </g>
    </g>

    <g v-else-if="kind === 'house'">
      <polygon points="-85,-7.5 15,42.5 85,7.5 85,-39 -15,-89 -85,-54" fill="#eac38a" />
      <polygon points="15,42.5 15,-4 50,-55 85,-39 85,7.5" fill="#ba784c" />

      <g transform="matrix(1 .5 0 1 -85 -7.5)">
        <path d="M 0 -5 H 100 M 4 0 V -46 M 96 0 V -46" stroke="#75412b" stroke-width="5" />
        <rect x="38" y="-34" width="24" height="34" fill="#713e28" />
        <circle cx="56" cy="-15" r="2" fill="#ffc34e" />
        <g v-for="x in [15, 70]" :key="x" :transform="`translate(${x} -31)`" stroke-width="2.5">
          <rect width="15" height="16" fill="#ffdf78" />
          <path d="M 7.5 0 V 16 M 0 8 H 15" />
        </g>
      </g>
      <polygon points="43,-24 57,-31 57,-15 43,-8" fill="#ffdf78" />

      <polygon points="-91,-54 -54,-109 52,-56 15,-1" fill="#b64528" />
      <path d="M -82 -67.5 l 106 53 M -73 -81 l 106 53 M -64 -94.5 l 106 53" stroke="#e97942" stroke-width="3" />
      <polyline points="15,-1 52,-56 91,-39" fill="none" stroke="#633425" stroke-width="6" />

      <polygon points="-42,-82 -42,-114 -30,-120 -18,-114 -18,-82 -30,-76" fill="#9d6652" />
      <path d="M -42 -114 L -30 -108 L -18 -114 M -30 -108 V -76" fill="#432a26" />
    </g>

    <g v-else-if="kind === 'castle'">
      <polygon points="-160,-65 -20,-135 160,-45 20,25" fill="#626779" />
      <polygon points="-160,-65 20,25 160,-45 160,0 20,80 -160,-10" fill="#909bb0" />
      <polygon points="20,25 20,80 160,0 160,-45" fill="#59667e" />

      <path d="M -77 31 V -3 Q -55 -27 -33 19 V 53 Z" fill="#482e27" />
      <path d="M -55 42 V -4 M -73 16 L -37 34" stroke="#af8352" stroke-width="4" />

      <g v-for="tower in towers" :key="tower.x" :transform="`translate(${tower.x} ${tower.y})`">
        <polygon points="-36,0 -36,-79 36,-79 36,0 0,18" fill="#b9c3cf" />
        <polygon points="0,18 0,-60 36,-79 36,0" fill="#6d7892" />
        <path d="M -36 -14 L 0 4 L 36 -14 M -36 -54 L 0 -36 L 36 -54" fill="none" stroke="#475568" stroke-width="3" />
        <path d="M -18 -41 V -25 M 18 -41 V -25" stroke-width="6" />

        <polygon points="-40,-80 0,-100 40,-80 40,-68 0,-48 -40,-68" fill="#808ea4" />
        <polygon points="-40,-80 0,-60 40,-80 0,-100" fill="#c6d1dd" />
        <polygon v-for="[x, y] in battlements" :key="x" :transform="`translate(${x} ${y})`"
          points="-8,0 -8,-12 0,-16 8,-12 8,0 0,4" fill="#dee2e9" />

        <g v-if="tower.flag">
          <line y1="-80" y2="-141" stroke-width="4" />
          <polygon points="0,-140 44,-140 33,-128 44,-116 0,-116" :fill="color" />
        </g>
      </g>
    </g>
  </g>
</template>

<script setup lang="ts">
defineProps<{ kind: string; color?: string }>()

const branches = [
  { y: -15, scale: 1.05, color: '#459647' },
  { y: -34, scale: 0.9, color: '#459647' },
  { y: -53, scale: 0.75, color: '#84bd54' },
]

const towers = [
  { x: -20, y: -72, flag: true },
  { x: -144, y: -10 },
  { x: 144, y: 10 },
  { x: 20, y: 72 },
]

const battlements = [[-30, -80], [-10, -70], [10, -70], [30, -80]]
</script>
