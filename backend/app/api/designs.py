from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

from app.catalog import example_v1 as catalog
from app.domain.design_factory import build_design, render
from app.domain.operations import apply_operations
from app.domain.spec import DomainError, spec_of
from app.domain.validation import Finding, new_errors, validate
from app.rules import example_v1 as rules
from app.schemas.design import ApplyOperationsRequest, CreateDesignRequest, Design, ValidateRequest
from app.schemas.response import ApiResponse

router = APIRouter()

# A hostile design can produce a quadratic number of findings; errors sort first, so they are kept.
MAX_FINDINGS = 200
BLOCKED = "This change breaks a design rule and was not applied"


def _report(findings: list[Finding]) -> dict:
    return {
        "rules_version": rules.RULES_VERSION,
        "example_rules": True,
        "valid": not any(f.severity == "error" for f in findings),
        "findings": [f.model_dump(mode="json") for f in findings[:MAX_FINDINGS]],
    }

# shortcut: stateless. The client holds the draft and sends it back with each batch of
# operations; add server-side sessions, revision checks and persistence with the database.


@router.get("/catalog", response_model=ApiResponse[dict])
def get_catalog() -> ApiResponse[dict]:
    return ApiResponse(success=True, data={
        "version": catalog.CATALOG_VERSION,
        "example_data": True,
        "limits_mm": catalog.LIMITS_MM,
        "materials": catalog.MATERIALS,
        "components": catalog.COMPONENTS,
        "accessories": catalog.ACCESSORIES,
        "templates": list(catalog.TEMPLATES),
    })


@router.post("/designs", response_model=ApiResponse[Design])
def create_design(request: CreateDesignRequest) -> ApiResponse[Design]:
    design = build_design(request.wardrobe_type, request.dimensions_mm, request.material_selections, request.template)
    return ApiResponse(success=True, data=design)


@router.post("/designs/validate", response_model=ApiResponse[dict])
def validate_design(request: ValidateRequest) -> ApiResponse[dict]:
    return ApiResponse(success=True, data=_report(validate(request.design)))


@router.post("/designs/operations", response_model=ApiResponse[Design])
def apply_design_operations(request: ApplyOperationsRequest):
    try:
        design = apply_operations(request.design, request.operations)
        # Compare with the current design as the engine would build it, not as the client sent it.
        errors = new_errors(render(spec_of(request.design)), design)
    except DomainError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    if errors:
        body = ApiResponse(success=False, error=BLOCKED, data=_report(errors))
        return JSONResponse(status_code=422, content=body.model_dump())
    return ApiResponse(success=True, data=design)
