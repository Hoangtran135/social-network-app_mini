import React, { useId, useState } from 'react';
import { Eye, EyeOff, LucideIcon } from 'lucide-react';

interface FormFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon?: LucideIcon;
  labelRight?: React.ReactNode; // thứ đặt bên phải nhãn (vd link "Quên mật khẩu?")
}

/**
 * Ô nhập có nhãn phía trên (và icon bên trái nếu có). Các thuộc tính khác (value, onChange...) truyền thẳng vào <input>.
 * Ô mật khẩu tự có nút hiện / ẩn mật khẩu.
 */
export const FormField: React.FC<FormFieldProps> = ({ label, icon: Icon, labelRight, className = '', type, ...inputProps }) => {
  const id = useId(); // id riêng để bấm vào nhãn thì con trỏ nhảy vào ô nhập
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword && showPassword ? 'text' : type;

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5 gap-2">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        {labelRight}
      </div>
      <div className="relative">
        {Icon && (
          <Icon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
        <input
          {...inputProps}
          id={id}
          type={inputType}
          className={`input ${Icon ? 'pl-10' : ''} ${isPassword ? 'pr-11' : ''} ${className}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className="absolute right-1 top-1/2 -translate-y-1/2 size-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  );
};
