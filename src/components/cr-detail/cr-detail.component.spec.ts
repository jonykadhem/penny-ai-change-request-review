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
		const actions = fixture.nativeElement.querySelector('.cr-actions');

		// Read-only users should not see approval or rejection actions.
		expect(actions).toBeNull();

		// They should still be able to view the change request.
		const title = fixture.nativeElement.querySelector('.cr-detail__header h2');
		expect(title.textContent).toContain('Add 1 unit of SKU-A');

		// They should still see the proposed changes.
		expect(fixture.nativeElement.querySelector('.cr-diff')).not.toBeNull();

		// They should still see the timeline.
		expect(fixture.nativeElement.querySelector('.cr-timeline')).not.toBeNull();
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

	it('shows an error message if the API fails to reject', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		component.rejectControl.setValue('incorrect quantity');
		TestBed.inject(CrApiService).failNext = true; // simulate API failure
		await component.reject();
		expect(component.detail?.status).toBe('PENDING_APPROVAL');
		expect(component.actionError).toBe('Network error');
		expect(component.rejectControl.value).toBe('incorrect quantity'); // value should remain unchanged
		expect(component.submitting).toBe(false);
	});

	it('prevents duplicate approvals while the api request is pending', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		const api = TestBed.inject(CrApiService);
		api.latencyMs = 100;
		const firstRequest = component.approve();
		expect(component.submitting).toBe(true);
		expect(component.detail?.status).toBe('PENDING_APPROVAL');
		await component.approve();
		await firstRequest;
		expect(component.detail?.status).toBe('APPROVED');
		expect(component.submitting).toBe(false);
		const approvalEntries = component.detail?.audit.filter((e) => e.action === 'APPROVE');
		expect(approvalEntries?.length).toBe(1);
	});

	it('renders the correct financial totals', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const totals = fixture.nativeElement.querySelector('.cr-detail__totals');

		expect(totals).toBeTruthy();
		expect(totals.textContent).toContain(
			fixture.componentInstance.fmt(8000)
		);
		expect(totals.textContent).toContain(
			fixture.componentInstance.fmt(8500)
		);
		expect(totals.textContent).toContain(
			fixture.componentInstance.fmt(500)
		);
	});

	it('renders the correct line item differences', async () => {
		const fixture = await render(users.approver, 'CR-1');

		const rows = fixture.nativeElement.querySelectorAll('.cr-diff__row');

		expect(rows.length).toBe(2);

		expect(rows[0].textContent).toContain('SKU-A');
		expect(rows[0].getAttribute('data-kind')).toBe('changed');

		expect(rows[1].textContent).toContain('SKU-B');
		expect(rows[1].getAttribute('data-kind')).toBe('unchanged');
	});
});
