import { LanguageSwitch } from './js/modules/LanguageSwitch';

new LanguageSwitch();
const ru = document.documentElement.lang === 'ru';
const inputs = [...document.querySelectorAll('.estimator input')];
const output = document.querySelector('.estimator output');
const dollars = new Intl.NumberFormat(ru ? 'ru' : 'en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2
});
function calculate() {
    if (inputs.some(input => !input.validity.valid)) {
        output.textContent = ru ? 'Заполните поля числами от 0 до 100 млн.' : 'Enter numbers from 0 to 100 million in all fields.';
        return;
    }
    const [hours, hourly, costs, setup] = inputs.map(input => input.valueAsNumber);
    const net = Math.round((hours * hourly - costs) * 100) / 100;
    const benefit = dollars.format(net);
    const months = net > 0 ? Math.ceil(setup / net) : 0;
    let payback = ru ? 'Затраты не окупаются' : 'No payback';
    if (net > 0) payback = ru ? 'Окупаемость за ' + months + ' мес.' : months + (months === 1 ? ' month' : ' months') + ' to pay back';
    if (!setup) payback = ru ? 'Нет разовых затрат' : 'No setup cost';
    output.textContent = benefit + (ru ? ' в месяц · ' : ' per month · ') + payback;
}
inputs.forEach(input => input.addEventListener('input', calculate));
calculate();
