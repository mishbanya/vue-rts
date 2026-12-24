export class Frontier {
  private entries: { node: number; score: number }[] = []

  get length() {
    return this.entries.length
  }

  push(node: number, score: number) {
    const entry = { node, score }
    let index = this.entries.length
    this.entries.push(entry)
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      if (this.entries[parent].score <= score) break
      this.entries[index] = this.entries[parent]
      index = parent
    }
    this.entries[index] = entry
  }

  pop() {
    const first = this.entries[0]
    const last = this.entries.pop()!
    if (!this.entries.length) return first.node
    let index = 0
    while (index * 2 + 1 < this.entries.length) {
      let child = index * 2 + 1
      const right = this.entries[child + 1]
      if (right && right.score < this.entries[child].score) child++
      if (last.score <= this.entries[child].score) break
      this.entries[index] = this.entries[child]
      index = child
    }
    this.entries[index] = last
    return first.node
  }
}
