import { mountFeedback } from './game-feedback.mjs'
mountFeedback({
  name: 'Starlight',
  icon: '/star-192.png',
  panel: '#142844',
  accent: '#f5d971',
  submit: () => 200,
})
let score = 0
const output = document.querySelector('#score')
function draw() {
  output.textContent = score + (score === 1 ? ' star collected' : ' stars collected')
}
draw()
document.querySelector('#collect').onclick = () => {
  score++
  draw()
}
