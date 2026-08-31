const button = document.querySelector<HTMLButtonElement>('#count')!;
let count = 0;
button.addEventListener('click', () => { button.textContent = `Count: ${++count}`; });
