const files = import.meta.glob(['./assets/**/*','!./assets/athlete/**'], { eager: true, query: '?url', import: 'default' })
export function asset(path) {
  return files['./assets/' + path]
}
