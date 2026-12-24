<template>
  <g stroke="#252635" stroke-width="1.15">
    <g v-if="kind === 'boat'">
      <polygon :transform="ground" points="18,0 6,10 -13,10 -13,-10 6,-10" fill="#99502d" stroke-width="2" />
      <line y2="-35" stroke="#57321f" stroke-width="3" />
      <path d="M 1 -34 Q 22 -20 15 -7 L 1 -9 Z" fill="#fff1ce" />
      <polygon points="-1,-35 -14,-31 -1,-27" :fill="color" />
    </g>

    <g v-else :transform="kind === 'worker' ? 'scale(.85)' : undefined">
      <g v-for="(side, index) in sides" :key="side" :transform="faceTransform(index)">
        <rect x="-8" y="-19" width="16" height="19" :fill="outfit.coat" />
        <rect x="-8" y="-6" width="16" height="6" fill="#472d28" />
        <rect x="-8" y="-17" width="16" height="4" :fill="color" />

        <path v-if="side === 'front'" d="M 0 0 V -6 M -7 -17 L 5 -6" stroke-width="2" />
        <g v-else-if="side === 'back'">
          <rect x="-6" y="-16" width="12" height="10" fill="#9d5932" />
          <line x1="-6" x2="6" y1="-13" y2="-13" />
        </g>
        <rect v-else x="-3" y="-15" width="6" height="10" rx="2" fill="#ebb078" />

        <rect x="-8" y="-32" width="16" height="13" :fill="side === 'back' ? outfit.hat : '#ffcb91'" />
        <path v-if="side === 'front'" d="M -4 -25 v 2 M 4 -25 v 2" stroke-width="2.4" />
        <g v-if="side === 'left' || side === 'right'" :transform="side === 'left' ? 'scale(-1 1)' : undefined">
          <rect x="-8" y="-31" width="9" height="11" :fill="outfit.hat" />
          <path d="M 5 -25 v 2" stroke-width="2" />
        </g>
        <rect x="-8" y="-33" width="16" height="6" :fill="outfit.hat" />
        <rect x="-8" y="-33" width="16" height="33" :fill="index === 1 ? '#15183247' : '#ffffff08'" stroke="none" />
      </g>

      <g transform="translate(0 -33)">
        <rect v-if="kind === 'worker'" :transform="ground" x="-10" y="-10" width="20" height="20" :fill="outfit.top" />
        <rect v-else :transform="ground" x="-8" y="-8" width="16" height="16" :fill="outfit.top" />
        <polygon v-if="kind === 'worker'" points="-7,0 -7,-5 0,-8 7,-5 7,0 0,3" fill="#f3bd55" />
        <polygon v-else-if="kind === 'archer'" points="-9,0 0,-10 9,0 0,5" fill="#438364" />
        <path v-else d="M -3 1 Q -6 -13 9 -9 L 5 -5 Q 1 -7 2 1 Z" fill="#e64536" />
      </g>

      <g :transform="toolTransform">
        <g v-if="kind === 'worker'" transform="rotate(18)">
          <line y1="11" y2="-12" stroke="#503124" stroke-width="3" />
          <path d="M -10 -6 Q 0 -20 10 -6 Q 0 -12 -10 -6 Z" fill="#dbe4eb" />
        </g>
        <g v-else-if="kind === 'archer'">
          <line y1="-15" y2="15" stroke="#ffe8be" />
          <path d="M 0 -15 Q 16 0 0 15" fill="none" stroke="#733b1b" stroke-width="3" />
          <path d="M -4 0 H 11 L 8 -2 V 2 L 11 0" fill="#e8e4de" />
        </g>
        <path v-else d="M -1 6 V 1 H -5 V -2 H -2 V -16 L 0 -20 L 2 -16 V -2 H 5 V 1 H 1 V 6 Z" fill="#e3f7ff" />
      </g>
    </g>
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { directions, type Direction } from '@/game/types'

const props = withDefaults(defineProps<{
  kind: string
  direction?: Direction
  color?: string
}>(), {
  direction: 'SE',
  color: '#faf0cf',
})

const outfits = {
  worker: { coat: '#bd6730', hat: '#8e4b25', top: '#ffda72' },
  archer: { coat: '#295944', hat: '#29533f', top: '#357655' },
  warrior: { coat: '#596d89', hat: '#566480', top: '#b5cbe0' },
}

const outfit = computed(() => {
  if (props.kind === 'worker' || props.kind === 'archer') return outfits[props.kind]
  return outfits.warrior
})

const visibleSides = {
  E: ['right', 'front'],
  SE: ['front'],
  S: ['front', 'left'],
  SW: ['left'],
  W: ['left', 'back'],
  NW: ['back'],
  N: ['back', 'right'],
  NE: ['right'],
} as const

const sides = computed(() => visibleSides[props.direction])
const ground = computed(() => `matrix(1 .5 -1 .5 0 0) rotate(${directions.indexOf(props.direction) * 45})`)
const toolTransform = computed(() => {
  const facingLeft = ['S', 'SW', 'W'].includes(props.direction)
  return facingLeft ? 'translate(-13 -10) scale(-1 1)' : 'translate(13 -10)'
})

function faceTransform(index: number) {
  if (sides.value.length === 1) return `translate(0 ${4 * Math.SQRT2}) scale(${Math.SQRT2} 1)`
  return index === 0 ? 'matrix(1 .5 0 1 -8 4)' : 'matrix(1 -.5 0 1 8 4)'
}
</script>
