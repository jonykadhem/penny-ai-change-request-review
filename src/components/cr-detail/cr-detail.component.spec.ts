import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CrDetailComponent } from './cr-detail.component';
import { SessionService } from '../../session/session.service';
import { users } from '../../api/fixtures';
import { ReqUser } from '../../models/cr.models';
import { CrApiService } from '../../api/cr-api.service';

const flush = () => new Promise((r) => setTimeout(r, 0));

async function render(user: ReqUser, id: string): Promise<ComponentFixture<CrDetailComponent>> {
	TestBed.configureTestingModule({
		imports: [CrDetailComponent],
		providers: [{ provide: SessionService, useValue: { user } }],
	});
	await TestBed.compileComponents();
	const fixture = TestBed.createComponent(CrDetailComponent);
	fixture.componentInstance.id = id;
	fixture.detectChanges(); // ngOnInit -> load()
	await flush(); // let the mock API resolve
	fixture.detectChanges(); // render the loaded state
	return fixture;
}

describe('CrDetailComponent', () => {
	it('loads and renders the change request title', async () => {
		const fixture = await render(users.approver, 'CR-1');
		expect(fixture.nativeElement.querySelector('.cr-detail__header h2').textContent).toContain('Add 1 unit of SKU-A');
	});

	it('disables Approve for a read-only viewer on a pending CR', async () => {
		const fixture = await render(users.viewer, 'CR-1'); // viewer: cr_r_o only; CR-1 is PENDING_APPROVAL
		const approveBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.cr-actions__approve');
		expect(approveBtn.disabled).toBe(true);
	});

	it('renders the timeline entries in chronological order', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const entries = fixture.nativeElement.querySelectorAll('.cr-timeline__entry');
		expect(entries.length).toBe(3);

		expect(entries[0].textContent).toContain('CREATE');
		expect(entries[1].textContent).toContain('SUBMIT');
		expect(entries[2].textContent).toContain('SEND_FOR_APPROVAL');
	});

	it('approves a pending change request', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		await component.approve();
		expect(component.detail?.status).toBe('APPROVED');
		expect(component.actionError).toBeUndefined();
		expect(component.submitting).toBe(false);
	});

	it('rejects a pending change request with a reason', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		component.rejectControl.setValue('incorrect quantity');
		await component.reject();
		expect(component.detail?.status).toBe('REJECTED');
		expect(component.detail?.audit[component.detail.audit.length - 1].note).toBe('incorrect quantity');
		expect(component.rejectControl.value).toBe('');
	});

	it('does not reject a change request without a reason', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		await component.reject();
		expect(component.detail?.status).toBe('PENDING_APPROVAL');
		expect(component.rejectControl.touched).toBe(true);
	});

	it('shows an error message if the API fails to approve', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		TestBed.inject(CrApiService).failNext = true; // simulate API failure
		await component.approve();
		expect(component.detail?.status).toBe('PENDING_APPROVAL');
		expect(component.actionError).toBe('Network error');
		expect(component.submitting).toBe(false);
	});
});
