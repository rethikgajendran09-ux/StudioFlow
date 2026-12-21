const teacherService = require('../services/teacherService');

async function list(req, res) {
  const teachers = await teacherService.listTeachers(req.validatedQuery);
  res.status(200).json({
    success: true,
    data: { teachers },
    meta: { count: teachers.length },
  });
}

async function getById(req, res) {
  const teacher = await teacherService.getTeacherById(req.validatedParams.id);
  res.status(200).json({
    success: true,
    data: { teacher },
  });
}

async function create(req, res) {
  const teacher = await teacherService.createTeacher(req.body);
  res.status(201).json({
    success: true,
    data: { teacher },
  });
}

async function update(req, res) {
  const teacher = await teacherService.updateTeacher(req.validatedParams.id, req.body);
  res.status(200).json({
    success: true,
    data: { teacher },
  });
}

async function updateStatus(req, res) {
  const teacher = await teacherService.setTeacherStatus(
    req.validatedParams.id,
    req.body.isActive
  );
  res.status(200).json({
    success: true,
    data: { teacher },
  });
}

module.exports = {
  list,
  getById,
  create,
  update,
  updateStatus,
};

