import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Category } from '../../types'
import './ServicePicker.css'

type Props = {
  categories: Category[]
  selected: string
  onSelect: (id: string) => void
}

export function ServicePicker({ categories, selected, onSelect }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  useEffect(() => {
    const row = track.current!
    function update() {
      const start = row.scrollLeft < 1
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1
      setEdges(prev => prev.start === start && prev.end === end ? prev : { start, end })
    }
    const observer = new ResizeObserver(update)
    observer.observe(row)
    row.addEventListener('scroll', update)
    update()
    return () => {
      observer.disconnect()
      row.removeEventListener('scroll', update)
    }
  }, [categories])

  useEffect(() => {
    track.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({
      block: 'nearest', inline: 'nearest',
    })
  }, [categories, selected])

  function move(direction: number) {
    const row = track.current!
    row.scrollBy({ left: direction * row.clientWidth * 0.85 })
  }

  return (
    <div className="service-picker" role="group" aria-label="Categorias de serviços">
      <button className="service-arrow" aria-label="Categorias anteriores"
        disabled={edges.start} onClick={() => move(-1)}><ChevronLeft size={20} /></button>
      <div className="service-track" ref={track}>
        {[{ id: '', name: 'Todos' }, ...categories].map(c => (
          <button key={c.id} aria-pressed={selected === c.id} onClick={() => onSelect(c.id)}>
            {c.name}
          </button>
        ))}
      </div>
      <button className="service-arrow" aria-label="Próximas categorias"
        disabled={edges.end} onClick={() => move(1)}><ChevronRight size={20} /></button>
    </div>
  )
}
