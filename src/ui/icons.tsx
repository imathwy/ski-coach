/** 24×24，线宽 2.25，圆头。全站只用这一套 */
interface P {
  size?: number;
  class?: string;
}
const svg = (d: preact.ComponentChildren) =>
  function Icon({ size = 24, class: cls }: P) {
    return (
      <svg class={cls} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        {d}
      </svg>
    );
  };

export const Play = svg(<path d="M8 5.2v13.6L18.8 12z" fill="currentColor" />);
export const Pause = svg(<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="4" />);
export const Close = svg(<path d="M6 6l12 12M18 6L6 18" />);
export const Check = svg(<path d="M5 12.8l4.6 4.6L19.5 7" />);
export const Back = svg(<path d="M14.5 5.5L8 12l6.5 6.5" />);
export const Forward = svg(<path d="M9.5 5.5L16 12l-6.5 6.5" />);
export const Sound = svg(
  <>
    <path d="M4 9.8v4.4h3.4L12 18V6L7.4 9.8z" />
    <path d="M15.6 9.2a4 4 0 010 5.6M18.2 6.6a7.6 7.6 0 010 10.8" />
  </>,
);
export const Mute = svg(
  <>
    <path d="M4 9.8v4.4h3.4L12 18V6L7.4 9.8z" />
    <path d="M16 9.8l4.6 4.4M20.6 9.8L16 14.2" />
  </>,
);
export const Warn = svg(<path d="M12 4.2L21 19.6H3zM12 10.2v4.2M12 17v.1" />);
