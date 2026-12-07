import { useRef, useState } from 'react';
import Field from '@telperion/react-utils/form/Field';
import { FormForwarded, type FormRef } from '@telperion/react-utils/form/Form';

interface Signup extends Record<string, unknown> {
	name: string;
	email: string;
}

const EMPTY: Signup = { name: '', email: '' };

/** `Form` reports its value on change and on a valid submit; `Field` validates by rule name */
export function FormDemo() {
	const form = useRef<FormRef>(null);
	const [value, setValue] = useState(EMPTY);
	const [submitted, setSubmitted] = useState<Signup>();

	return (
		<div className="lab-grid">
			<section className="lab-card">
				<FormForwarded<Signup> ref={form} defaultValues={EMPTY} onChange={setValue} onSubmit={setSubmitted} className="lab-form" noValidate>
					<Field
						name="name"
						required
						render={({ field, fieldState }) => (
							<label className="lab-label">
								Name
								<input {...field} className="lab-input" />
								{fieldState.error && <span className="lab-error">Required</span>}
							</label>
						)}
					/>
					<Field
						name="email"
						rules={{ extend: ['required', 'email'] }}
						render={({ field, fieldState }) => (
							<label className="lab-label">
								Email
								<input {...field} className="lab-input" />
								{fieldState.error && <span className="lab-error">{fieldState.error.message || 'Required'}</span>}
							</label>
						)}
					/>
					<div className="lab-row">
						<button className="lab-button">Submit</button>
						<button type="button" className="lab-button lab-button-quiet" onClick={() => form.current?.setValue('email', 'ada@example.com')}>
							setValue('email', …)
						</button>
					</div>
				</FormForwarded>
			</section>
			<section className="lab-card">
				<h3>onChange</h3>
				<pre className="lab-code">{JSON.stringify(value, null, 2)}</pre>
				<h3>onSubmit</h3>
				<pre className="lab-code">{submitted ? JSON.stringify(submitted, null, 2) : 'Not submitted yet'}</pre>
			</section>
		</div>
	);
}
