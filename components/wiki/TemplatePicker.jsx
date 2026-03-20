'use client';

import { X } from '@/components/icons';

/* ─── Built-in templates ─── */
export const WIKI_TEMPLATES = [
  {
    id: 'sop',
    name: 'Standard Operating Procedure',
    icon: '📋',
    description: 'Document a repeatable process step by step',
    blocks: [
      { id: '1', type: 'h1',        html: 'Standard Operating Procedure' },
      { id: '2', type: 'paragraph', html: '<strong>Owner:</strong> [Name]' },
      { id: '3', type: 'paragraph', html: '<strong>Last Reviewed:</strong> [Date]' },
      { id: '4', type: 'paragraph', html: '<strong>Version:</strong> 1.0' },
      { id: '5', type: 'divider',   html: '' },
      { id: '6', type: 'h2',        html: 'Purpose' },
      { id: '7', type: 'paragraph', html: 'Describe the purpose of this procedure and when it should be used.' },
      { id: '8', type: 'h2',        html: 'Scope' },
      { id: '9', type: 'paragraph', html: 'Define who this SOP applies to and any relevant boundaries.' },
      { id: '10', type: 'h2',       html: 'Prerequisites' },
      { id: '11', type: 'bullet',   html: 'Required access or tools' },
      { id: '12', type: 'bullet',   html: 'Knowledge or training required' },
      { id: '13', type: 'h2',       html: 'Steps' },
      { id: '14', type: 'numbered', html: 'Step one — describe the action clearly' },
      { id: '15', type: 'numbered', html: 'Step two — include screenshots or links if helpful' },
      { id: '16', type: 'numbered', html: 'Step three — describe expected outcome' },
      { id: '17', type: 'h2',       html: 'Troubleshooting' },
      { id: '18', type: 'paragraph', html: 'Common issues and how to resolve them.' },
    ],
  },
  {
    id: 'onboarding',
    name: 'Employee Onboarding',
    icon: '🎉',
    description: 'Guide for new team members joining the workspace',
    blocks: [
      { id: '1', type: 'h1',        html: 'Welcome to the Team!' },
      { id: '2', type: 'paragraph', html: 'We\'re thrilled to have you. This guide will help you get set up quickly.' },
      { id: '3', type: 'h2',        html: 'Day 1 Checklist' },
      { id: '4', type: 'checklist', html: 'Complete account setup', checked: false },
      { id: '5', type: 'checklist', html: 'Join team Slack/Chat channels', checked: false },
      { id: '6', type: 'checklist', html: 'Read team handbook', checked: false },
      { id: '7', type: 'checklist', html: 'Meet your onboarding buddy', checked: false },
      { id: '8', type: 'h2',        html: 'Tools & Access' },
      { id: '9', type: 'bullet',    html: '<strong>Project Management:</strong> Bordly (you\'re already here!)' },
      { id: '10', type: 'bullet',   html: '<strong>Communication:</strong> Chat channels listed below' },
      { id: '11', type: 'bullet',   html: '<strong>Documentation:</strong> This Wiki' },
      { id: '12', type: 'h2',       html: 'Key Contacts' },
      { id: '13', type: 'paragraph', html: 'List the key people and their roles here.' },
      { id: '14', type: 'h2',       html: 'First Week Goals' },
      { id: '15', type: 'numbered', html: 'Understand team structure and current projects' },
      { id: '16', type: 'numbered', html: 'Attend team stand-up meetings' },
      { id: '17', type: 'numbered', html: 'Complete first task' },
    ],
  },
  {
    id: 'meeting',
    name: 'Meeting Notes',
    icon: '📝',
    description: 'Capture meeting agenda, notes, and action items',
    blocks: [
      { id: '1', type: 'h1',        html: 'Meeting Notes — [Title]' },
      { id: '2', type: 'paragraph', html: '<strong>Date:</strong> [Date] &nbsp; <strong>Time:</strong> [Time]' },
      { id: '3', type: 'paragraph', html: '<strong>Attendees:</strong> [Names]' },
      { id: '4', type: 'paragraph', html: '<strong>Facilitator:</strong> [Name]' },
      { id: '5', type: 'divider',   html: '' },
      { id: '6', type: 'h2',        html: 'Agenda' },
      { id: '7', type: 'numbered',  html: 'Agenda item 1' },
      { id: '8', type: 'numbered',  html: 'Agenda item 2' },
      { id: '9', type: 'h2',        html: 'Discussion Notes' },
      { id: '10', type: 'paragraph', html: 'Key points discussed...' },
      { id: '11', type: 'h2',       html: 'Decisions Made' },
      { id: '12', type: 'bullet',   html: 'Decision 1' },
      { id: '13', type: 'h2',       html: 'Action Items' },
      { id: '14', type: 'checklist', html: '[Owner] — Action item 1', checked: false },
      { id: '15', type: 'checklist', html: '[Owner] — Action item 2', checked: false },
      { id: '16', type: 'h2',       html: 'Next Meeting' },
      { id: '17', type: 'paragraph', html: 'Date: [Date] &nbsp; Agenda: [Topics]' },
    ],
  },
  {
    id: 'product-spec',
    name: 'Product Specification',
    icon: '🚀',
    description: 'Define a product feature end to end',
    blocks: [
      { id: '1', type: 'h1',        html: 'Product Spec — [Feature Name]' },
      { id: '2', type: 'paragraph', html: '<strong>Status:</strong> Draft &nbsp; <strong>Author:</strong> [Name] &nbsp; <strong>Date:</strong> [Date]' },
      { id: '3', type: 'divider',   html: '' },
      { id: '4', type: 'h2',        html: 'Problem Statement' },
      { id: '5', type: 'paragraph', html: 'What problem are we solving? Who is affected and how severely?' },
      { id: '6', type: 'h2',        html: 'Goals & Success Metrics' },
      { id: '7', type: 'bullet',    html: 'Goal 1: [Metric]' },
      { id: '8', type: 'bullet',    html: 'Goal 2: [Metric]' },
      { id: '9', type: 'h2',        html: 'Non-Goals' },
      { id: '10', type: 'paragraph', html: 'Explicitly state what this spec does NOT cover.' },
      { id: '11', type: 'h2',       html: 'User Stories' },
      { id: '12', type: 'paragraph', html: 'As a [user type], I want to [do something] so that [value].' },
      { id: '13', type: 'h2',       html: 'Design & Technical Approach' },
      { id: '14', type: 'paragraph', html: 'High-level design decisions and technical approach.' },
      { id: '15', type: 'h2',       html: 'Open Questions' },
      { id: '16', type: 'bullet',   html: 'Question 1?' },
      { id: '17', type: 'h2',       html: 'Timeline' },
      { id: '18', type: 'paragraph', html: '<strong>Scoping:</strong> [Date] | <strong>Dev Start:</strong> [Date] | <strong>Launch:</strong> [Date]' },
    ],
  },
  {
    id: 'retro',
    name: 'Retrospective',
    icon: '🔄',
    description: 'Reflect on what went well, what didn\'t, and next steps',
    blocks: [
      { id: '1', type: 'h1',        html: 'Retrospective — [Sprint / Period]' },
      { id: '2', type: 'paragraph', html: '<strong>Date:</strong> [Date] &nbsp; <strong>Team:</strong> [Team Name]' },
      { id: '3', type: 'divider',   html: '' },
      { id: '4', type: 'h2',        html: '✅ What Went Well' },
      { id: '5', type: 'bullet',    html: 'Item 1' },
      { id: '6', type: 'bullet',    html: 'Item 2' },
      { id: '7', type: 'h2',        html: '🔧 What Needs Improvement' },
      { id: '8', type: 'bullet',    html: 'Item 1' },
      { id: '9', type: 'bullet',    html: 'Item 2' },
      { id: '10', type: 'h2',       html: '💡 Ideas & Experiments' },
      { id: '11', type: 'bullet',   html: 'Idea 1' },
      { id: '12', type: 'h2',       html: '📋 Action Items' },
      { id: '13', type: 'checklist', html: '[Owner] — Action item', checked: false },
      { id: '14', type: 'h2',       html: '📊 Metrics This Period' },
      { id: '15', type: 'paragraph', html: 'Key numbers from the period.' },
    ],
  },
  {
    id: 'decision',
    name: 'Decision Record',
    icon: '⚖️',
    description: 'Document an architectural or strategic decision',
    blocks: [
      { id: '1', type: 'h1',        html: 'Decision Record — [Short Title]' },
      { id: '2', type: 'paragraph', html: '<strong>Date:</strong> [Date] &nbsp; <strong>Status:</strong> Proposed | Accepted | Deprecated' },
      { id: '3', type: 'paragraph', html: '<strong>Decision Makers:</strong> [Names]' },
      { id: '4', type: 'divider',   html: '' },
      { id: '5', type: 'h2',        html: 'Context' },
      { id: '6', type: 'paragraph', html: 'What is the issue that we\'re seeing that is motivating this decision or change?' },
      { id: '7', type: 'h2',        html: 'Decision' },
      { id: '8', type: 'paragraph', html: 'What is the change that we\'re proposing and/or doing?' },
      { id: '9', type: 'h2',        html: 'Options Considered' },
      { id: '10', type: 'h3',       html: 'Option A — [Name]' },
      { id: '11', type: 'paragraph', html: 'Pros: ... &nbsp; Cons: ...' },
      { id: '12', type: 'h3',       html: 'Option B — [Name]' },
      { id: '13', type: 'paragraph', html: 'Pros: ... &nbsp; Cons: ...' },
      { id: '14', type: 'h2',       html: 'Consequences' },
      { id: '15', type: 'paragraph', html: 'What becomes easier or more difficult because of this decision?' },
    ],
  },
  {
    id: 'handbook',
    name: 'Team Handbook',
    icon: '📖',
    description: 'Define how your team works together',
    blocks: [
      { id: '1', type: 'h1',        html: 'Team Handbook' },
      { id: '2', type: 'paragraph', html: 'This handbook describes how we work as a team — our values, processes, and norms.' },
      { id: '3', type: 'h2',        html: 'Our Mission' },
      { id: '4', type: 'paragraph', html: 'Describe your team\'s purpose and goals.' },
      { id: '5', type: 'h2',        html: 'Team Values' },
      { id: '6', type: 'bullet',    html: '<strong>Value 1</strong> — what this means for how we work' },
      { id: '7', type: 'bullet',    html: '<strong>Value 2</strong> — what this means for how we work' },
      { id: '8', type: 'h2',        html: 'Communication Norms' },
      { id: '9', type: 'paragraph', html: 'How we communicate, response time expectations, and preferred channels.' },
      { id: '10', type: 'h2',       html: 'Meetings' },
      { id: '11', type: 'paragraph', html: 'List recurring meetings, their purpose, and expected preparation.' },
      { id: '12', type: 'h2',       html: 'How We Work' },
      { id: '13', type: 'paragraph', html: 'Sprint cadence, planning process, and how decisions get made.' },
      { id: '14', type: 'h2',       html: 'Onboarding' },
      { id: '15', type: 'paragraph', html: 'Link to onboarding guide and key contacts for new members.' },
    ],
  },
];

/* ─── Component ─── */
export default function TemplatePicker({ onSelect, onClose }) {
  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 640, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-hd">
          <div style={{ fontWeight: 700, fontSize: 15 }}>Choose a Template</div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>
        <div className="modal-body" style={{ overflowY: 'auto', flex: 1 }}>
          <div className="tpl-grid">
            {WIKI_TEMPLATES.map(tpl => (
              <div
                key={tpl.id}
                className="tpl-card"
                onClick={() => { onSelect(tpl); onClose(); }}
              >
                <div className="tpl-icon">{tpl.icon}</div>
                <div className="tpl-name">{tpl.name}</div>
                <div className="tpl-desc">{tpl.description}</div>
              </div>
            ))}
            {/* Blank */}
            <div
              className="tpl-card tpl-blank"
              onClick={() => { onSelect(null); onClose(); }}
            >
              <div className="tpl-icon">📄</div>
              <div className="tpl-name">Blank Page</div>
              <div className="tpl-desc">Start from scratch</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
