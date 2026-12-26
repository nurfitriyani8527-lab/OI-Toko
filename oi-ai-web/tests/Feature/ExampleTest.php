<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    use RefreshDatabase;

    public function test_landing_page_loads_and_guest_dashboard_redirects_to_login(): void
    {
        $this->get('/')->assertStatus(200);
        $this->get('/dashboard')->assertRedirect('/login');
        $this->get('/login')->assertStatus(200);
    }
}
