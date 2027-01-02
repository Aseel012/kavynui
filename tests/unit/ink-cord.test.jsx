import { it, expect, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, act } from '@testing-library/react'
import InkCord from '@/kavyn/ink-cord'
import { justAdded, showcase } from '@/lib/home'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('is discoverable on the home page', () => {
  expect(justAdded().some((c) => c.slug === 'ink-cord')).toBe(true)
  expect(
    showcase()
      .flatMap((f) => f.items)
      .some((c) => c.slug === 'ink-cord')
  ).toBe(true)
})

it('reports width and ink while respecting controlled values', () => {
  const onSizeChange = vi.fn(),
    onColorChange = vi.fn()
  render(<InkCord size={3} color="#ff5936" onSizeChange={onSizeChange} onColorChange={onColorChange} />)
  const input = screen.getByRole('slider')
  fireEvent.change(input, { target: { value: '14' } })
  fireEvent.click(screen.getByRole('button', { name: 'Jade' }))
  expect(onSizeChange).toHaveBeenCalledWith(14)
  expect(onColorChange).toHaveBeenCalledWith('#26ac84')
  expect(input.value).toBe('3')
})

it('preserves movement across reversals and settles after cancellation', () => {
  vi.useFakeTimers()
  vi.stubGlobal('PointerEvent', MouseEvent)
  const { container } = render(<InkCord />)
  const input = screen.getByRole('slider'),
    path = container.querySelector('path')
  input.setPointerCapture = vi.fn()
  input.parentElement.getBoundingClientRect = () => ({ left: 0, width: 324 })
  const shape = () => path.getAttribute('d')
  const rest = shape()
  fireEvent.pointerDown(input)
  act(() => vi.advanceTimersByTime(80))
  expect(shape()).not.toBe(rest)
  fireEvent.pointerMove(input, { clientX: 55 })
  fireEvent.pointerUp(input)
  act(() => vi.advanceTimersByTime(48))
  const partial = shape()
  fireEvent.pointerDown(input)
  expect(shape()).toBe(partial)
  fireEvent.pointerCancel(input)
  act(() => vi.advanceTimersByTime(1800))
  expect(shape()).toBe(rest)
  expect(vi.getTimerCount()).toBe(0)
})

it('skips animation with reduced motion and updates the sample', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const { container } = render(<InkCord sketch />)
  const input = screen.getByRole('slider')
  fireEvent.keyDown(input, { key: 'ArrowRight' })
  fireEvent.change(input, { target: { value: '18' } })
  expect(input.value).toBe('18')
  expect(
    container.querySelector('g[opacity][pointer-events="none"] > text').parentElement.getAttribute('opacity')
  ).toBe('1')
  fireEvent.blur(input)
  expect(
    container.querySelector('g[opacity][pointer-events="none"] > text').parentElement.getAttribute('opacity')
  ).toBe('0')
})

function setup() {
  vi.stubGlobal('PointerEvent', MouseEvent)
  const { container } = render(<InkCord sketch image="/first.jpg" alternateImage="/alps.jpg" />)
  const input = screen.getByRole('slider')
  const surface = screen.getByLabelText('Drawing surface')
  input.setPointerCapture = surface.setPointerCapture = vi.fn()
  input.parentElement.getBoundingClientRect = surface.getBoundingClientRect = () => ({
    left: 100,
    top: 0,
    width: 162,
    height: 108,
  })
  const tap = (name) => fireEvent.click(screen.getByRole('button', { name }))
  const draw = () => {
    fireEvent.pointerDown(surface, { clientX: 130, clientY: 32 })
    fireEvent.pointerMove(surface, { clientX: 160, clientY: 45 })
    fireEvent.pointerUp(surface, { clientX: 165, clientY: 48 })
  }
  return { input, container, tap, draw }
}
it('accepts a tap followed by a scaled drag, then releases capture', () => {
  const { input } = setup()
  fireEvent.pointerDown(input, { clientX: 128 })
  fireEvent.pointerUp(input, { clientX: 128 })
  expect(input.value).toBe('6')
  fireEvent.pointerDown(input, { clientX: 110 })
  expect(input.value).toBe('1')
  fireEvent.pointerMove(input, { clientX: 238 })
  expect(input.value).toBe('18')
  fireEvent.pointerUp(input, { clientX: 238 })
  fireEvent.pointerMove(input, { clientX: 110 })
  expect(input.value).toBe('18')
})
it('undoes and redoes an example mark, and clears without removing the photo', () => {
  const { tap, container } = setup()
  const count = () =>
    container.querySelectorAll(
      'path[stroke-width="2.5"], path[stroke-width="2.4"], path[stroke-width="3"][stroke="#ff5936"]'
    ).length
  expect(count()).toBe(3)
  tap('Undo')
  expect(count()).toBe(2)

  tap('Redo')
  expect(count()).toBe(3)

  tap('Clear')
  expect(count()).toBe(0)
  expect(container.querySelector('image')).toBeTruthy()
})
it.each(['Pen', 'Circle', 'Box', 'Arrow', 'Eraser'])('draws with %s and reverses it', (tool) => {
  const { tap, container, draw } = setup()

  tap(tool)
  draw()
  const selector = tool === 'Eraser' ? 'mask' : 'path[stroke="#ff5936"][stroke-width="6"]'
  const stroke = container.querySelector(selector)
  expect(stroke).toBeTruthy()
  if (tool === 'Circle') expect(stroke.getAttribute('d')).toContain('A')
  if (tool === 'Box') expect(stroke.getAttribute('d')).toContain('H')
  if (tool === 'Arrow') expect(stroke.getAttribute('d')).toContain('l')
  tap('Undo')
  expect(container.querySelector(selector)).toBeNull()
})

it('keeps independent edits and undo histories on each print', () => {
  const { tap, draw, container } = setup()
  const stroke = () => container.querySelector('path[stroke="#ff5936"][stroke-width="6"]')
  draw()
  expect(stroke()).toBeTruthy()
  tap('Next postcard')
  expect(stroke()).toBeNull()
  tap('Clear')
  tap('Next postcard')
  expect(stroke()).toBeTruthy()
  tap('Undo')
  expect(stroke()).toBeNull()
  tap('Next postcard')
  expect(container.querySelector('path[stroke="#fffdf2"]')).toBeNull()
  tap('Undo')
  expect(container.querySelector('path[stroke="#fffdf2"]')).toBeTruthy()
})
