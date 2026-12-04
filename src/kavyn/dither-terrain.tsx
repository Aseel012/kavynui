'use client'

import DitherField, { type DitherFieldProps } from './dither-field'

export default function DitherTerrain({ pattern = 'terrain', dither = 'bayer4', pixel = 3, levels = 2, cursor = 'glow', contrast = 1.5, invert = false, fade = true, color = '', color2 = '', speed = 1, intensity = 1, scale = 1, interactive = true, className = '', style, children }: DitherFieldProps) {
  return (
    <DitherField pattern={pattern} dither={dither} pixel={pixel} levels={levels} cursor={cursor} contrast={contrast} invert={invert} fade={fade} color={color} color2={color2} speed={speed} intensity={intensity} scale={scale} interactive={interactive} className={className} style={style}>
      {children}
    </DitherField>
  )
}
