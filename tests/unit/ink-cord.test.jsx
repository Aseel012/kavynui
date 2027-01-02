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
  fireEvent.click(screen.getByRole('button', { name: 'Ink color' }))
  fireEvent.change(screen.getByLabelText('Hex color'), { target: { value: '#18a589' } })
  expect(onSizeChange).toHaveBeenCalledWith(14)
  expect(onColorChange).toHaveBeenCalledWith('#18a589')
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
  fireEvent.click(screen.getByRole('button', { name: 'Edit photo' }))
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
  const { container } = render(<InkCord sketch image="/ink-cord-alps.jpg" sample />)
  fireEvent.click(screen.getByRole('button', { name: 'Edit photo' }))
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
  expect(input.value).toBe('4')
  fireEvent.pointerDown(input, { clientX: 109 })
  expect(input.value).toBe('1')
  fireEvent.pointerMove(input, { clientX: 238 })
  expect(input.value).toBe('18')
  fireEvent.pointerUp(input, { clientX: 238 })
  fireEvent.pointerMove(input, { clientX: 109 })
  expect(input.value).toBe('18')
})
it('undoes and redoes an example mark, and clears without removing the photo', () => {
  const { tap, container } = setup()
  const count = () => container.querySelectorAll('path[stroke="#ffdc58"]').length
  expect(count()).toBe(2)
  tap('Undo')
  expect(count()).toBe(1)

  tap('Redo')
  expect(count()).toBe(2)

  tap('Clear')
  expect(count()).toBe(0)
  expect(container.querySelector('image')).toBeTruthy()
})
it.each(['Pen', 'Circle', 'Arrow', 'Eraser'])('draws with %s and reverses it', (tool) => {
  const { tap, container, draw } = setup()

  tap(tool)
  draw()
  const selector = tool === 'Eraser' ? 'mask' : 'path[stroke="#ffdc58"][stroke-width="4"]'
  const stroke = container.querySelector(selector)
  expect(stroke).toBeTruthy()
  if (tool === 'Circle') expect(stroke.getAttribute('d')).toContain('A')

  if (tool === 'Arrow') expect(stroke.getAttribute('d')).toContain('l')
  tap('Undo')
  expect(container.querySelector(selector)).toBeNull()
})

it('shows a single photo and the pencil before revealing the controls', () => {
  const { container } = render(<InkCord sketch sample image="/ink-cord-alps.jpg" />)
  expect(container.querySelectorAll('image').length).toBe(1)
  expect(screen.getAllByRole('button').length).toBe(1)
  expect(screen.getByRole('slider').disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Edit photo' }))
  for (const name of ['Done', 'Pen', 'Circle', 'Arrow', 'Eraser', 'Clear', 'Undo', 'Redo', 'Ink color'])
    expect(screen.getByRole('button', { name })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Box' })).toBeNull()
  expect(screen.getByRole('slider').disabled).toBe(false)
})
it('retains edits and selection through Done and Escape', () => {
  const { tap, container, draw } = setup()
  tap('Circle')
  draw()
  tap('Done')
  expect(screen.queryByRole('button', { name: 'Circle' })).toBeNull()
  tap('Edit photo')
  const button = screen.getByRole('button', { name: 'Circle' })
  expect(button.getAttribute('aria-pressed')).toBe('true')
  expect(container.querySelector('path[stroke-width="4"]')).toBeTruthy()
  fireEvent.keyDown(button, { key: 'Escape' })
  expect(screen.getByRole('button', { name: 'Edit photo' })).toBeTruthy()
})
it('reverses while opening and settles inside the viewBox', () => {
  vi.useFakeTimers()
  const { container, tap } = setup()
  const photo = container.querySelector('.ic-photo')
  act(() => vi.advanceTimersByTime(64))
  const mid = photo.getAttribute('transform')
  tap('Done')
  expect(photo.getAttribute('transform')).toBe(mid)
  act(() => vi.advanceTimersByTime(1200))
  expect(container.querySelector('.ic-rail').getAttribute('opacity')).toBe('0')
  tap('Edit photo')
  act(() => vi.advanceTimersByTime(1200))
  expect(container.querySelector('.ic-rail').getAttribute('opacity')).toBe('1')
  expect(photo.getAttribute('transform')).toContain('translate(12 12)')
  expect(vi.getTimerCount()).toBe(0)
})

it('selects hue and shade by pointer without changing previously drawn ink', () => {
  const { tap, draw, container } = setup()
  tap('Ink color')
  const wheel = screen.getByLabelText('Color wheel')
  wheel.getBoundingClientRect = () => ({ width: 200, height: 200, left: 0, top: 0 })
  wheel.setPointerCapture = vi.fn()
  function point(x, y) {
    fireEvent.pointerDown(wheel, { clientX: x, clientY: y })
    fireEvent.pointerUp(wheel)
  }
  point(184, 100)
  point(150, 50)
  expect(screen.getByLabelText('Hex color').value).toBe('#FF0000')
  point(100, 100)
  expect(screen.getByLabelText('Hex color').value).toBe('#804040')
  tap('Ink color')
  draw()
  expect(container.querySelector('path[stroke="#804040"]')).toBeTruthy()
  expect(container.querySelectorAll('path[stroke="#ffdc58"]').length).toBe(2)
})
it('supports hex entry, keyboard changes and Escape without closing the editor', () => {
  const { tap } = setup()
  tap('Ink color')
  const field = screen.getByLabelText('Hex color')
  fireEvent.change(field, { target: { value: '00FF00' } })
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Brightness' }), { key: 'End' })
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Saturation' }), { key: 'Home' })
  expect(field.value).toBe('#FFFFFF')
  fireEvent.change(field, { target: { value: 'bad!' } })
  fireEvent.blur(field)
  expect(field.value).toBe('#FFFFFF')
  fireEvent.keyDown(field, { key: 'Escape' })
  expect(screen.queryByLabelText('Hex color')).toBeNull()
  expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy()
})
it('keeps the arrow shaft straight for tiny deviations and bends it for a deliberate arc', () => {
  const { tap, container } = setup()
  const surface = screen.getByLabelText('Drawing surface')
  tap('Arrow')
  function arrow(y) {
    fireEvent.pointerDown(surface, { clientX: 110, clientY: 45 })
    fireEvent.pointerMove(surface, { clientX: 145, clientY: y })
    fireEvent.pointerUp(surface, { clientX: 180, clientY: 45 })
  }
  arrow(44)
  expect(container.querySelector('path[stroke-width="4"]').getAttribute('d')).toContain('Q90 90 160 90')
  tap('Undo')
  arrow(20)
  expect(container.querySelector('path[stroke-width="4"]').getAttribute('d')).toContain('Q90 -10 160 90')
  tap('Undo')
  fireEvent.pointerDown(surface, { clientX: 130, clientY: 45 })
  fireEvent.pointerUp(surface, { clientX: 130, clientY: 45 })
  expect(container.querySelector('path[stroke-width="4"]')).toBeNull()
})
