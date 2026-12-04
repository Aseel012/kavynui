'use client'

import ShaderBackground, { type ShaderBackgroundProps } from './shader-bg'

// Dither Field: a whole family of dithered backgrounds in one file. You pick a pattern (what moves), a dither
// style (how it is turned into pixels), a pixel size, how many tones, and how the cursor touches it.
// It runs on the shared shader runner, so it follows your theme (ink on paper), pauses off screen, draws a
// still frame for reduced motion and works on software WebGL too. Written for KavynUI, no code copied from elsewhere.

export type DitherPattern = 'waves' | 'ripples' | 'plasma' | 'terrain' | 'grid' | 'rain' | 'vortex' | 'orbs'
export type DitherStyle = 'bayer8' | 'bayer4' | 'halftone' | 'lines' | 'noise' | 'grain'
export type DitherCursor = 'none' | 'glow' | 'ripple' | 'push'

const PATTERNS: DitherPattern[] = ['waves', 'ripples', 'plasma', 'terrain', 'grid', 'rain', 'vortex', 'orbs']
const STYLES: DitherStyle[] = ['bayer8', 'bayer4', 'halftone', 'lines', 'noise', 'grain']
const CURSORS: DitherCursor[] = ['none', 'glow', 'ripple', 'push']

const FRAG = `
uniform float uPattern;uniform float uStyle;uniform float uPixel;uniform float uLevels;
uniform float uCursor;uniform float uContrast;uniform float uInvert;uniform float uFade;
float bayer2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
float bayer4(vec2 a){return bayer2(.5*a)*.25+bayer2(a);}
float bayer8(vec2 a){return bayer4(.5*a)*.25+bayer2(a);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}

float field(vec2 p,float t){
 if(uPattern<.5){
  float w=fbm(p*1.1+vec2(t*.18,-t*.1)+1.6*fbm(p*.7-t*.12));
  return .5+.5*sin(w*9.-t*.9+p.y*1.5);
 }
 if(uPattern<1.5){
  vec2 a=vec2(sin(t*.23)*.5,cos(t*.19)*.3),b=vec2(cos(t*.17+2.)*.6,sin(t*.21+1.)*.4);
  float r=sin(length(p-a)*13.-t*1.8)+sin(length(p-b)*11.+t*1.4);
  return .5+.25*r;
 }
 if(uPattern<2.5){
  float v=sin(p.x*3.+t*.6)+sin(p.y*3.4-t*.5)+sin((p.x+p.y)*2.6+t*.45)+sin(length(p)*5.-t*.7);
  return .5+.25*v;
 }
 if(uPattern<3.5){
  float h=fbm(p*1.25+vec2(t*.04,t*.02));
  float band=abs(fract(h*8.)-.5)*2.;
  return mix(h,1.-smoothstep(.0,.35,band),.55);
 }
 if(uPattern<4.5){
  vec2 q=floor(p*9.);
  float d=length(p);
  float a=sin(q.x*.7+q.y*.9+t*1.2)*.5+.5;
  float b=smoothstep(.1,.9,sin(d*7.-t*1.1)*.5+.5);
  return mix(a,b,.55);
 }
 if(uPattern<5.5){
  float col=floor(p.x*22.);
  float sp=.35+hash(vec2(col,3.))*.9;
  float y=fract(p.y*.6+t*.12*sp+hash(vec2(col,9.)));
  return pow(y,2.2)*(.5+.5*hash(vec2(col,1.)));
 }
 if(uPattern<6.5){
  float r=length(p),a=atan(p.y,p.x);
  return (.5+.5*sin(a*3.+r*9.-t*1.3+fbm(p*2.)*2.))*smoothstep(1.4,.1,r)+.25*fbm(p*3.);
 }
 float f=0.;
 for(int i=0;i<5;i++){
  float k=float(i);
  vec2 o=vec2(sin(t*.21+k*1.7)*.62,cos(t*.17+k*2.3)*.38);
  f+=.07/(.012+dot(p-o,p-o));
 }
 return clamp(f*.28,0.,1.2);
}

void main(){
 float px=max(1.,floor(uPixel*uPx+.5));
 vec2 cell=floor(gl_FragCoord.xy/px);
 vec2 c=((cell+.5)*px-.5*uRes)/uRes.y;
 vec2 p=c*uScale*1.7;
 float t=uTime*.6;
 vec2 mp=pointer()*uScale*1.7;
 float m=uMouse.w;
 if(uCursor>2.5){vec2 d=p-mp;p+=normalize(d+1e-4)*exp(-3.*dot(d,d)/(uScale*uScale))*.35*m;}
 float f=field(p,t);
 float d=length(c-pointer());
 if(uCursor>.5&&uCursor<1.5)f+=m*(.55+.4*uMouse.z)*exp(-7.*d);
 if(uCursor>1.5&&uCursor<2.5)f+=m*(.28+.3*uMouse.z)*sin(d*38.-uTime*5.)*exp(-3.5*d);
 f=clamp((f-.5)*uContrast+.5,0.,1.);
 f*=mix(1.,smoothstep(1.5,.2,length(c)),uFade);
 f=mix(f,1.-f,uInvert);
 float v;
 float L=max(2.,uLevels);
 if(uStyle<2.5||uStyle>4.5){
  float th;
  if(uStyle<.5)th=bayer8(cell);
  else if(uStyle<1.5)th=bayer4(cell);
  else if(uStyle<4.5&&uStyle>1.5&&uStyle<2.5)th=0.;
  else th=ign(cell);
  if(uStyle>1.5&&uStyle<2.5){
   vec2 g=rot(.785)*(gl_FragCoord.xy/(px*2.));
   g=fract(g)-.5;
   v=step(length(g),sqrt(f)*.72);
  }else{
   v=floor(f*(L-1.)+th)/(L-1.);
  }
 }else if(uStyle<3.5){
  float y=fract(gl_FragCoord.y/(px*2.))-.5;
  v=step(abs(y)*2.,f*.95);
  v=floor(v*(L-1.)+.5)/(L-1.);
 }else{
  float th=hash(cell+floor(uTime*8.)*.0);
  v=floor(f*(L-1.)+th)/(L-1.);
 }
 paint(clamp(v,0.,1.),f);
}
`

export interface DitherFieldProps extends ShaderBackgroundProps {
  /** What moves: waves, ripples, plasma, terrain, grid, rain, vortex or orbs. */
  pattern?: DitherPattern
  /** How it becomes pixels: bayer8, bayer4, halftone dots, lines, noise or grain. */
  dither?: DitherStyle
  /** Size of one dither pixel, in CSS pixels. */
  pixel?: number
  /** Tones per colour. 2 is pure one-bit, 4 or more gives a posterised look. */
  levels?: number
  /** What the cursor does: none, glow, ripple (rings out of the pointer) or push (bends the pattern). */
  cursor?: DitherCursor
  /** Contrast of the field, 0.5 to 3. */
  contrast?: number
  /** Swap ink and paper inside the pattern. */
  invert?: boolean
  /** Fade the pattern out toward the edges so text stays readable. */
  fade?: boolean
}

const idx = <T,>(list: T[], v: T, fallback: number) => { const i = list.indexOf(v); return i < 0 ? fallback : i }
const n = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d)

export default function DitherField({ pattern = 'waves', dither = 'bayer8', pixel = 3, levels = 2, cursor = 'glow', contrast = 1.4, invert = false, fade = true, color = '', color2 = '', speed = 1, intensity = 1, scale = 1, interactive = true, allowSoftware = true, className = '', style, children }: DitherFieldProps) {
  return (
    <ShaderBackground
      frag={FRAG}
      uniforms={{
        uPattern: idx(PATTERNS, pattern, 0),
        uStyle: idx(STYLES, dither, 0),
        uPixel: n(pixel, 1, 16, 3),
        uLevels: Math.round(n(levels, 2, 8, 2)),
        uCursor: idx(CURSORS, cursor, 1),
        uContrast: n(contrast, 0.5, 3, 1.4),
        uInvert: invert ? 1 : 0,
        uFade: fade ? 1 : 0,
      }}
      color={color} color2={color2} speed={speed} intensity={intensity} scale={scale}
      interactive={interactive} allowSoftware={allowSoftware} className={className} style={style}
    >
      {children}
    </ShaderBackground>
  )
}
